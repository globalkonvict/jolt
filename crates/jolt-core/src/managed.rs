//! Node.js installed for Jolt only: download, checksum, unpack and remove.
//!
//! Why it exists: with no runtime on the machine, onboarding offers Node.js LTS
//! from nodejs.org, verified against SHASUMS256.txt, with no system changes
//! (BUILD_BRIEF section 5.2, ADR 0022).
//! Talks to: nodejs.org over HTTPS, the system `tar`, and runtime detection
//! (`DetectOptions::managed`).
// shortcut: file is over 300 lines (about 430 of code, the rest tests and a test server)
// because T-008 allowed this one file; split download and tests out when it next changes.

use crate::runtimes::Version;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::fmt;
use std::fs::{self, File};
use std::io::{self, Read, Write};
use std::path::{Component, Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use ts_rs::TS;
use ureq::tls::{RootCerts, TlsConfig};

/// `https://nodejs.org/dist`, the only place Node.js is downloaded from.
pub const DIST: &str = "https://nodejs.org/dist";

/// What the install is doing, for the progress bar.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(tag = "phase", rename_all = "camelCase")]
#[ts(export, export_to = "ipc.ts")]
pub enum Progress {
    /// Finding the newest LTS release and its checksum.
    Checking,
    /// Downloading the archive.
    Downloading {
        /// Bytes received so far.
        #[ts(type = "number")]
        received: u64,
        /// The archive's size, when the server said.
        #[ts(type = "number | null")]
        total: Option<u64>,
    },
    /// Comparing the download with its checksum.
    Verifying,
    /// Unpacking the archive with the system `tar`.
    Unpacking,
}

/// Why installing or removing a managed Node.js failed.
#[derive(Debug)]
pub enum ManagedError {
    /// A download failed or the server answered with an error.
    Network {
        /// What was being downloaded.
        url: String,
        /// What went wrong.
        detail: String,
    },
    /// A URL outside `https://nodejs.org/dist/` was asked for.
    NotNodejsOrg {
        /// The refused URL.
        url: String,
    },
    /// `index.json` could not be read or lists no LTS release.
    BadIndex {
        /// What was wrong with it.
        detail: String,
    },
    /// Node.js publishes no build for this operating system and processor.
    UnsupportedPlatform {
        /// `std::env::consts::OS`.
        os: String,
        /// `std::env::consts::ARCH`.
        arch: String,
    },
    /// SHASUMS256.txt has no line for the archive.
    NoChecksum {
        /// The archive's file name.
        file: String,
    },
    /// The download's SHA-256 differs from SHASUMS256.txt; it was deleted.
    ChecksumMismatch,
    /// The cancel flag was set; the partial download was deleted.
    Cancelled,
    /// The system `tar` could not be found.
    NoTar,
    /// `tar` failed, or the archive held no `node` executable.
    Unpack {
        /// What `tar` said, or what was missing.
        detail: String,
    },
    /// Reading or writing Jolt's data folder failed.
    Files(io::Error),
    /// `remove` was given a path that is not inside `<data_dir>/runtimes`.
    NotManaged {
        /// The refused path.
        path: PathBuf,
    },
}

impl fmt::Display for ManagedError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        const MANUAL: &str = "install Node.js from nodejs.org and Jolt will find it";
        match self {
            ManagedError::Network { url, detail } => write!(
                f,
                "could not download {url} ({detail}). Check your internet connection and try again, or {MANUAL}."
            ),
            ManagedError::NotNodejsOrg { url } => write!(
                f,
                "refused to download {url}: Jolt only downloads Node.js from {DIST}/. Please report this as a bug, and {MANUAL}."
            ),
            ManagedError::BadIndex { detail } => write!(
                f,
                "could not read the list of Node.js releases ({detail}). Try again later, or {MANUAL}."
            ),
            ManagedError::UnsupportedPlatform { os, arch } => write!(
                f,
                "Node.js has no ready-made download for {os} on {arch}. Install Node.js, Bun or Deno yourself and Jolt will find it."
            ),
            ManagedError::NoChecksum { file } => write!(
                f,
                "nodejs.org lists no checksum for {file}, so nothing was installed. Try again later, or {MANUAL}."
            ),
            ManagedError::ChecksumMismatch => write!(
                f,
                "The download did not match its checksum, so it was deleted. Try again; if it keeps happening, {MANUAL}."
            ),
            ManagedError::Cancelled => write!(
                f,
                "the install was cancelled and its partial download deleted. Start it again when you are ready."
            ),
            ManagedError::NoTar => write!(
                f,
                "Jolt needs the system `tar` program to unpack Node.js and could not find it. Please {MANUAL}."
            ),
            ManagedError::Unpack { detail } => write!(
                f,
                "could not unpack Node.js ({detail}). Check free disk space and try again, or {MANUAL}."
            ),
            ManagedError::Files(error) => write!(
                f,
                "could not write to Jolt's data folder ({error}). Check free disk space and permissions, then try again."
            ),
            ManagedError::NotManaged { path } => write!(
                f,
                "{} is not a Node.js that Jolt installed, so it was not removed. Uninstall it the way it was installed.",
                path.display()
            ),
        }
    }
}

impl std::error::Error for ManagedError {}

/// The newest LTS release in `index.json`.
pub fn latest_lts(index_json: &str) -> Result<Version, ManagedError> {
    let bad = |detail: String| ManagedError::BadIndex { detail };
    let releases: Vec<serde_json::Value> =
        serde_json::from_str(index_json).map_err(|e| bad(e.to_string()))?;
    // `lts` is `false` for current releases and the codename, such as "Jod", for LTS ones.
    releases
        .iter()
        .filter(|release| release["lts"].is_string())
        .filter_map(|release| Version::find_in(release["version"].as_str()?))
        .max()
        .ok_or_else(|| bad("it lists no LTS release".into()))
}

/// The archive file name for `os`/`arch` as Rust names them (`std::env::consts`):
/// `node-v<version>-darwin-<arm64|x64>.tar.gz`, `-linux-<x64|arm64>.tar.gz`, `-win-<x64|arm64>.zip`.
pub fn archive_name(version: Version, os: &str, arch: &str) -> Result<String, ManagedError> {
    let unsupported = || ManagedError::UnsupportedPlatform {
        os: os.into(),
        arch: arch.into(),
    };
    let (platform, extension) = match os {
        "macos" => ("darwin", "tar.gz"),
        "linux" => ("linux", "tar.gz"),
        "windows" => ("win", "zip"),
        _ => return Err(unsupported()),
    };
    let cpu = match arch {
        "aarch64" => "arm64",
        "x86_64" => "x64",
        _ => return Err(unsupported()),
    };
    Ok(format!("node-v{version}-{platform}-{cpu}.{extension}"))
}

/// The SHA-256 (hex) for `file_name` in a SHASUMS256.txt.
pub fn expected_hash(shasums: &str, file_name: &str) -> Result<String, ManagedError> {
    // Each line is `<64 hex digits>  <file name>`.
    for line in shasums.lines() {
        let mut words = line.split_whitespace();
        let (Some(hash), Some(name)) = (words.next(), words.next()) else {
            continue;
        };
        if name == file_name && hash.len() == 64 && hash.chars().all(|c| c.is_ascii_hexdigit()) {
            return Ok(hash.to_ascii_lowercase());
        }
    }
    Err(ManagedError::NoChecksum {
        file: file_name.into(),
    })
}

/// Downloads, verifies and unpacks Node.js LTS into `<data_dir>/runtimes/node-v<version>/`
/// and returns the path of its `node` executable. Checks `cancel` between chunks.
/// Blocks until done, so call it from a background thread. If that version is
/// already installed, returns it without downloading.
pub fn install_lts(
    data_dir: &Path,
    progress: &dyn Fn(Progress),
    cancel: &AtomicBool,
) -> Result<PathBuf, ManagedError> {
    install_from(DIST, data_dir, progress, cancel)
}

/// The `node` executables of every managed install, for `DetectOptions::managed`.
/// Newest version first.
pub fn executables(data_dir: &Path) -> Vec<PathBuf> {
    let runtimes = data_dir.join("runtimes");
    let Ok(entries) = fs::read_dir(&runtimes) else {
        return Vec::new();
    };
    let mut found: Vec<(Option<Version>, PathBuf)> = entries
        .flatten()
        .map(|entry| entry.file_name().to_string_lossy().into_owned())
        .filter(|name| !name.starts_with('.'))
        .map(|name| {
            let executable = node_executable(&runtimes.join(&name));
            (Version::find_in(&name), executable)
        })
        .filter(|(_, executable)| executable.is_file())
        .collect();
    found.sort_by(|a, b| b.cmp(a));
    found
        .into_iter()
        .map(|(_, executable)| executable)
        .collect()
}

/// Deletes the managed install that contains `executable`; refuses paths outside `<data_dir>/runtimes`.
pub fn remove(data_dir: &Path, executable: &Path) -> Result<(), ManagedError> {
    let refuse = || ManagedError::NotManaged {
        path: executable.to_path_buf(),
    };
    // Canonical paths have no `..` and no symlinks, so a path that only looks
    // like it is inside the runtimes folder is caught by `strip_prefix`.
    let runtimes = fs::canonicalize(data_dir.join("runtimes")).map_err(|_| refuse())?;
    let real = fs::canonicalize(executable).map_err(|_| refuse())?;
    let inside = real.strip_prefix(&runtimes).map_err(|_| refuse())?;
    let mut parts = inside.components();
    // The install folder is the first part; the executable must be somewhere below it.
    let (Some(Component::Normal(install)), Some(_)) = (parts.next(), parts.next()) else {
        return Err(refuse());
    };
    if install.to_string_lossy().starts_with('.') {
        return Err(refuse());
    }
    fs::remove_dir_all(runtimes.join(install)).map_err(ManagedError::Files)
}

/// [`install_lts`] with the server passed in. Only unit tests pass anything but [`DIST`].
pub(crate) fn install_from(
    base: &str,
    data_dir: &Path,
    progress: &dyn Fn(Progress),
    cancel: &AtomicBool,
) -> Result<PathBuf, ManagedError> {
    progress(Progress::Checking);
    let agent = agent();
    let version = latest_lts(&get_text(&agent, &format!("{base}/index.json"))?)?;
    let runtimes = data_dir.join("runtimes");
    let target = runtimes.join(format!("node-v{version}"));
    if node_executable(&target).is_file() {
        return Ok(node_executable(&target));
    }
    let file_name = archive_name(version, std::env::consts::OS, std::env::consts::ARCH)?;
    let release = format!("{base}/v{version}");
    let shasums = get_text(&agent, &format!("{release}/SHASUMS256.txt"))?;
    let expected = expected_hash(&shasums, &file_name)?;

    let work = runtimes.join(".download");
    // An install that was killed may have left files here.
    let _ = fs::remove_dir_all(&work);
    fs::create_dir_all(&work).map_err(ManagedError::Files)?;
    let archive = work.join(&file_name);
    let url = format!("{release}/{file_name}");
    let result = download(&agent, &url, &archive, &expected, progress, cancel).and_then(|()| {
        progress(Progress::Unpacking);
        unpack(&archive, &work, &target)
    });
    // Whatever happened, the partial or rejected download and any half-unpacked files go.
    let _ = fs::remove_dir_all(&work);
    result
}

/// Streams `url` into `archive`, hashing as it goes, then compares the hash
/// with `expected`. Checks `cancel` between chunks. The caller deletes `archive`.
fn download(
    agent: &ureq::Agent,
    url: &str,
    archive: &Path,
    expected: &str,
    progress: &dyn Fn(Progress),
    cancel: &AtomicBool,
) -> Result<(), ManagedError> {
    let mut response = get(agent, url)?;
    let total = response.body().content_length();
    let mut body = response.body_mut().as_reader();
    let mut file = File::create(archive).map_err(ManagedError::Files)?;
    let mut hasher = Sha256::new();
    let mut chunk = vec![0; 64 * 1024];
    let mut received = 0;
    loop {
        if cancel.load(Ordering::Relaxed) {
            return Err(ManagedError::Cancelled);
        }
        let n = match body.read(&mut chunk) {
            Ok(0) => break,
            Ok(n) => n,
            Err(error) if error.kind() == io::ErrorKind::Interrupted => continue,
            Err(error) => {
                return Err(ManagedError::Network {
                    url: url.into(),
                    detail: error.to_string(),
                });
            }
        };
        hasher.update(&chunk[..n]);
        file.write_all(&chunk[..n]).map_err(ManagedError::Files)?;
        received += n as u64;
        progress(Progress::Downloading { received, total });
    }
    progress(Progress::Verifying);
    if to_hex(&hasher.finalize()) != expected {
        return Err(ManagedError::ChecksumMismatch);
    }
    Ok(())
}

/// Unpacks a verified `archive` into `work`, then renames its Node.js folder to
/// `target`, so `target` only ever appears complete. The caller deletes `work`.
fn unpack(archive: &Path, work: &Path, target: &Path) -> Result<PathBuf, ManagedError> {
    let unpacked = work.join("unpacked");
    fs::create_dir(&unpacked).map_err(ManagedError::Files)?;
    untar(archive, &unpacked)?;
    // The archive holds one folder named like the file, such as node-v24.11.1-darwin-arm64/.
    let file_name = archive.file_name().unwrap_or_default().to_string_lossy();
    let stem = file_name
        .trim_end_matches(".zip")
        .trim_end_matches(".tar.gz");
    let folder = unpacked.join(stem);
    if !node_executable(&folder).is_file() {
        return Err(ManagedError::Unpack {
            detail: format!("{file_name} holds no node executable where expected"),
        });
    }
    fs::rename(&folder, target).map_err(ManagedError::Files)?;
    Ok(node_executable(target))
}

/// The HTTPS client: the operating system's certificates, no redirects, and timeouts.
/// Package search (`search.rs`) uses it too, so TLS is set up in one place.
pub(crate) fn agent() -> ureq::Agent {
    // ureq is built without webpki-roots, so rustls has no roots unless the OS verifier is chosen.
    let tls = TlsConfig::builder()
        .root_certs(RootCerts::PlatformVerifier)
        .build();
    ureq::Agent::config_builder()
        .tls_config(tls)
        // A redirect could lead away from nodejs.org/dist, so none are followed.
        .max_redirects(0)
        .timeout_connect(Some(Duration::from_secs(30)))
        .timeout_per_read(Some(Duration::from_secs(30)))
        .build()
        .into()
}

/// GETs `url`, refusing anything outside [`DIST`] and any answer but success.
fn get(agent: &ureq::Agent, url: &str) -> Result<ureq::http::Response<ureq::Body>, ManagedError> {
    let from_nodejs = url
        .strip_prefix(DIST)
        .is_some_and(|rest| rest.starts_with('/'));
    // Unit tests serve files from a local server; no other build can.
    let from_test_server = cfg!(test) && url.starts_with("http://127.0.0.1:");
    if !(from_nodejs || from_test_server) {
        return Err(ManagedError::NotNodejsOrg { url: url.into() });
    }
    let network = |detail: String| ManagedError::Network {
        url: url.into(),
        detail,
    };
    let response = agent.get(url).call().map_err(|e| network(e.to_string()))?;
    if !response.status().is_success() {
        return Err(network(format!(
            "the server answered {}",
            response.status()
        )));
    }
    Ok(response)
}

/// GETs a small text file (ureq caps it at 10 MB).
fn get_text(agent: &ureq::Agent, url: &str) -> Result<String, ManagedError> {
    get(agent, url)?
        .body_mut()
        .read_to_string()
        .map_err(|e| ManagedError::Network {
            url: url.into(),
            detail: e.to_string(),
        })
}

/// Unpacks with the system `tar`. On Windows, `Command` looks in System32 before
/// `PATH`, so this is Windows' own bsdtar, which also reads `.zip`.
fn untar(archive: &Path, into: &Path) -> Result<(), ManagedError> {
    let output = Command::new("tar")
        .arg("-xf")
        .arg(archive)
        .arg("-C")
        .arg(into)
        .stdin(Stdio::null())
        .output()
        .map_err(|e| match e.kind() {
            io::ErrorKind::NotFound => ManagedError::NoTar,
            _ => ManagedError::Unpack {
                detail: e.to_string(),
            },
        })?;
    if !output.status.success() {
        let detail = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(ManagedError::Unpack { detail });
    }
    Ok(())
}

/// Where an unpacked Node.js keeps its executable.
fn node_executable(install: &Path) -> PathBuf {
    if cfg!(windows) {
        install.join("node.exe")
    } else {
        install.join("bin").join("node")
    }
}

fn to_hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::{Cell, RefCell};
    use std::net::{TcpListener, TcpStream};

    /// An excerpt of nodejs.org/dist/index.json, newest first, `files` shortened.
    const INDEX: &str = r#"[
{"version":"v25.2.1","date":"2025-11-17","files":["linux-x64","osx-arm64-tar","win-x64-zip"],"npm":"11.6.2","lts":false,"security":false},
{"version":"v24.11.1","date":"2025-11-11","files":["linux-x64","osx-arm64-tar","win-x64-zip"],"npm":"11.6.2","lts":"Krypton","security":false},
{"version":"v22.21.1","date":"2025-10-28","files":["linux-x64","osx-arm64-tar","win-x64-zip"],"npm":"10.9.4","lts":"Jod","security":false},
{"version":"v23.11.1","date":"2025-05-14","files":["linux-x64","osx-arm64-tar","win-x64-zip"],"npm":"10.9.2","lts":false,"security":false}
]"#;
    const LTS: Version = Version::new(24, 11, 1);
    const FAKE_NODE: &str = "#!/bin/sh\necho v24.11.1\n";

    /// A unique temporary folder, removed when dropped.
    struct Temp(PathBuf);
    impl Temp {
        fn new(name: &str) -> Temp {
            let dir =
                std::env::temp_dir().join(format!("jolt-managed-{name}-{}", std::process::id()));
            let _ = fs::remove_dir_all(&dir);
            fs::create_dir_all(&dir).unwrap();
            Temp(dir.canonicalize().unwrap())
        }
    }
    impl Drop for Temp {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    /// Serves `files` (URL path, body) on a local port until the test process ends.
    fn serve(files: Vec<(String, Vec<u8>)>) -> String {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let base = format!("http://{}", listener.local_addr().unwrap());
        std::thread::spawn(move || {
            for stream in listener.incoming().flatten() {
                // A client that hangs up early (cancel) is not the server's problem.
                let _ = respond(stream, &files);
            }
        });
        base
    }

    fn respond(mut stream: TcpStream, files: &[(String, Vec<u8>)]) -> io::Result<()> {
        let mut head = Vec::new();
        let mut byte = [0];
        while !head.ends_with(b"\r\n\r\n") {
            stream.read_exact(&mut byte)?;
            head.push(byte[0]);
        }
        let head = String::from_utf8_lossy(&head);
        let path = head.split_whitespace().nth(1).unwrap_or_default();
        let Some((_, body)) = files.iter().find(|(p, _)| p == path) else {
            return stream.write_all(
                b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
            );
        };
        let length = body.len();
        write!(
            stream,
            "HTTP/1.1 200 OK\r\nContent-Length: {length}\r\nConnection: close\r\n\r\n"
        )?;
        stream.write_all(body)
    }

    /// This machine's archive name for the test release.
    fn file_name() -> String {
        archive_name(LTS, std::env::consts::OS, std::env::consts::ARCH).unwrap()
    }

    /// Builds this machine's archive with the real Node.js layout, using the system `tar`.
    fn fake_archive(dir: &Path) -> Vec<u8> {
        let file = file_name();
        let stem = file.trim_end_matches(".zip").trim_end_matches(".tar.gz");
        let executable = node_executable(&dir.join(stem));
        fs::create_dir_all(executable.parent().unwrap()).unwrap();
        fs::write(&executable, FAKE_NODE).unwrap();
        fs::write(dir.join(stem).join("README.md"), "Node.js").unwrap();
        // bsdtar reads by content, so a gzipped tar named .zip unpacks on Windows too.
        let status = Command::new("tar")
            .arg("-czf")
            .arg(dir.join(&file))
            .arg("-C")
            .arg(dir)
            .arg(stem)
            .status()
            .unwrap();
        assert!(status.success());
        fs::read(dir.join(&file)).unwrap()
    }

    /// A server with index.json, the release's SHASUMS256.txt and its archive.
    fn release_server(archive: Vec<u8>, hash: &str) -> String {
        let file = file_name();
        let shasums = format!("{}  node-v24.11.1.tar.gz\n{hash}  {file}\n", "a".repeat(64));
        serve(vec![
            ("/index.json".into(), INDEX.into()),
            ("/v24.11.1/SHASUMS256.txt".into(), shasums.into_bytes()),
            (format!("/v24.11.1/{file}"), archive),
        ])
    }

    fn no_cancel() -> AtomicBool {
        AtomicBool::new(false)
    }

    #[test]
    fn the_newest_lts_release_is_chosen() {
        assert_eq!(latest_lts(INDEX).unwrap(), LTS);
        let no_lts = r#"[{"version":"v25.2.1","lts":false}]"#;
        assert!(matches!(
            latest_lts(no_lts),
            Err(ManagedError::BadIndex { .. })
        ));
        assert!(matches!(
            latest_lts("<html>"),
            Err(ManagedError::BadIndex { .. })
        ));
    }

    #[test]
    fn archive_names_cover_six_platforms() {
        let cases = [
            ("macos", "aarch64", "node-v24.11.1-darwin-arm64.tar.gz"),
            ("macos", "x86_64", "node-v24.11.1-darwin-x64.tar.gz"),
            ("linux", "x86_64", "node-v24.11.1-linux-x64.tar.gz"),
            ("linux", "aarch64", "node-v24.11.1-linux-arm64.tar.gz"),
            ("windows", "x86_64", "node-v24.11.1-win-x64.zip"),
            ("windows", "aarch64", "node-v24.11.1-win-arm64.zip"),
        ];
        for (os, arch, name) in cases {
            assert_eq!(archive_name(LTS, os, arch).unwrap(), name);
        }
        for (os, arch) in [("freebsd", "x86_64"), ("linux", "riscv64")] {
            assert!(matches!(
                archive_name(LTS, os, arch),
                Err(ManagedError::UnsupportedPlatform { .. })
            ));
        }
    }

    #[test]
    fn the_hash_line_for_the_file_is_found() {
        let a = "a".repeat(64);
        let b = "B".repeat(64);
        let shasums = format!(
            "{a}  node-v24.11.1-darwin-arm64.tar.gz\n{b}  node-v24.11.1-darwin-arm64.tar.xz\n"
        );
        let found = expected_hash(&shasums, "node-v24.11.1-darwin-arm64.tar.xz").unwrap();
        assert_eq!(found, "b".repeat(64));
        assert!(matches!(
            expected_hash(&shasums, "node-v24.11.1-darwin-x64.tar.gz"),
            Err(ManagedError::NoChecksum { .. })
        ));
        let short = "abc  node.tar.gz\n";
        assert!(expected_hash(short, "node.tar.gz").is_err());
    }

    #[test]
    fn only_nodejs_org_dist_urls_are_fetched() {
        let agent = agent();
        for url in [
            "https://example.com/dist/index.json",
            "https://nodejs.org.example.com/dist/index.json",
            "http://nodejs.org/dist/index.json",
            "https://nodejs.org/distx/index.json",
            "https://nodejs.org/download/release/index.json",
            "http://localhost:80/index.json",
        ] {
            let refused = matches!(get(&agent, url), Err(ManagedError::NotNodejsOrg { .. }));
            assert!(refused, "{url} was not refused");
        }
    }

    #[test]
    fn installs_from_a_local_server() {
        let t = Temp::new("install");
        fs::create_dir(t.0.join("fixture")).unwrap();
        let archive = fake_archive(&t.0.join("fixture"));
        let size = archive.len() as u64;
        let base = release_server(archive.clone(), &to_hex(&Sha256::digest(&archive)));
        let data = t.0.join("data");
        let phases = RefCell::new(Vec::new());
        let record = |p| phases.borrow_mut().push(p);

        let executable = install_from(&base, &data, &record, &no_cancel()).unwrap();
        assert_eq!(
            executable,
            node_executable(&data.join("runtimes/node-v24.11.1"))
        );
        assert_eq!(fs::read_to_string(&executable).unwrap(), FAKE_NODE);
        assert!(data.join("runtimes/node-v24.11.1/README.md").is_file());
        assert!(!data.join("runtimes/.download").exists());
        assert_eq!(executables(&data), std::slice::from_ref(&executable));
        let done = Progress::Downloading {
            received: size,
            total: Some(size),
        };
        let phases = phases.take();
        assert_eq!(phases.first(), Some(&Progress::Checking));
        assert!(phases.contains(&done));
        assert_eq!(
            phases[phases.len() - 2..],
            [Progress::Verifying, Progress::Unpacking]
        );

        // Asked again, it finds the install and downloads nothing.
        let again = RefCell::new(Vec::new());
        let record = |p| again.borrow_mut().push(p);
        assert_eq!(
            install_from(&base, &data, &record, &no_cancel()).unwrap(),
            executable
        );
        assert_eq!(again.take(), [Progress::Checking]);
    }

    #[test]
    fn a_wrong_hash_deletes_the_download_and_unpacks_nothing() {
        let t = Temp::new("wrong-hash");
        fs::create_dir(t.0.join("fixture")).unwrap();
        let archive = fake_archive(&t.0.join("fixture"));
        let size = archive.len() as u64;
        let base = release_server(archive, &"0".repeat(64));
        let data = t.0.join("data");
        let phases = RefCell::new(Vec::new());
        let record = |p| phases.borrow_mut().push(p);

        let error = install_from(&base, &data, &record, &no_cancel()).unwrap_err();
        assert!(matches!(error, ManagedError::ChecksumMismatch), "{error}");
        let phases = phases.take();
        assert!(phases.contains(&Progress::Downloading {
            received: size,
            total: Some(size)
        }));
        assert_eq!(phases.last(), Some(&Progress::Verifying));
        assert!(!data.join("runtimes/.download").exists());
        assert!(!data.join("runtimes/node-v24.11.1").exists());
        assert!(executables(&data).is_empty());
    }

    #[test]
    fn cancel_deletes_the_partial_download() {
        let t = Temp::new("cancel");
        let base = release_server(vec![7; 1 << 20], &"0".repeat(64));
        let data = t.0.join("data");
        let partial = data.join("runtimes/.download").join(file_name());
        let cancel = AtomicBool::new(false);
        let seen = Cell::new(None);
        let on_progress = |p| {
            if let Progress::Downloading { received, total } = p {
                seen.set(Some((received, total, partial.is_file())));
                cancel.store(true, Ordering::Relaxed);
            }
        };

        let error = install_from(&base, &data, &on_progress, &cancel).unwrap_err();
        assert!(matches!(error, ManagedError::Cancelled), "{error}");
        let (received, total, existed) = seen.get().unwrap();
        assert!(existed, "the partial file was never written");
        assert!(received < 1 << 20, "cancel came after the whole download");
        assert_eq!(total, Some(1 << 20));
        assert!(!partial.exists());
        assert!(!data.join("runtimes/.download").exists());
    }

    #[test]
    fn missing_files_on_the_server_are_errors() {
        let t = Temp::new("missing");
        let data = t.0.join("data");
        let only_index = serve(vec![("/index.json".into(), INDEX.into())]);
        let error = install_from(&only_index, &data, &|_| {}, &no_cancel()).unwrap_err();
        assert!(matches!(error, ManagedError::Network { .. }), "{error}");

        let other_file = format!("{}  node-v24.11.1-aix-ppc64.tar.gz\n", "a".repeat(64));
        let base = serve(vec![
            ("/index.json".into(), INDEX.into()),
            ("/v24.11.1/SHASUMS256.txt".into(), other_file.into_bytes()),
        ]);
        let error = install_from(&base, &data, &|_| {}, &no_cancel()).unwrap_err();
        assert!(matches!(error, ManagedError::NoChecksum { .. }), "{error}");
        assert!(
            !data.join("runtimes").exists(),
            "nothing is written before the checks pass"
        );
    }

    #[test]
    fn executables_lists_installs_newest_first() {
        let t = Temp::new("list");
        for folder in ["node-v22.12.0", "node-v24.11.1", ".download/node-v25.0.0"] {
            let executable = node_executable(&t.0.join("runtimes").join(folder));
            fs::create_dir_all(executable.parent().unwrap()).unwrap();
            fs::write(&executable, FAKE_NODE).unwrap();
        }
        fs::create_dir_all(t.0.join("runtimes/node-v26.0.0")).unwrap();
        let runtimes = t.0.join("runtimes");
        assert_eq!(
            executables(&t.0),
            [
                node_executable(&runtimes.join("node-v24.11.1")),
                node_executable(&runtimes.join("node-v22.12.0")),
            ]
        );
        assert!(executables(&t.0.join("nothing-here")).is_empty());
    }

    #[test]
    fn remove_deletes_only_managed_installs() {
        let t = Temp::new("remove");
        let data = t.0.join("data");
        let runtimes = data.join("runtimes");
        let managed = node_executable(&runtimes.join("node-v24.11.1"));
        let outside = node_executable(&t.0.join("elsewhere"));
        let download = node_executable(&runtimes.join(".download/unpacked"));
        for executable in [&managed, &outside, &download] {
            fs::create_dir_all(executable.parent().unwrap()).unwrap();
            fs::write(executable, FAKE_NODE).unwrap();
        }
        fs::write(runtimes.join("loose-file"), "").unwrap();

        let dotted = runtimes.join("node-v24.11.1/../../elsewhere");
        let refused = [
            outside.clone(),
            node_executable(&dotted),
            download,
            runtimes.join("loose-file"),
            runtimes.clone(),
            runtimes.join("node-v9.9.9/bin/node"),
        ];
        for path in refused {
            let error = remove(&data, &path).unwrap_err();
            assert!(matches!(error, ManagedError::NotManaged { .. }), "{error}");
        }
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(t.0.join("elsewhere"), runtimes.join("node-v1.0.0"))
                .unwrap();
            let through_link = node_executable(&runtimes.join("node-v1.0.0"));
            assert!(remove(&data, &through_link).is_err());
        }
        assert!(outside.is_file());

        remove(&data, &managed).unwrap();
        assert!(!runtimes.join("node-v24.11.1").exists());
        assert!(outside.is_file());
        assert!(runtimes.is_dir());
        assert!(remove(&t.0.join("no-data"), &managed).is_err());
    }

    #[test]
    fn every_error_says_what_to_do_next() {
        let errors = [
            ManagedError::Network {
                url: "u".into(),
                detail: "d".into(),
            },
            ManagedError::NotNodejsOrg { url: "u".into() },
            ManagedError::BadIndex { detail: "d".into() },
            ManagedError::UnsupportedPlatform {
                os: "o".into(),
                arch: "a".into(),
            },
            ManagedError::NoChecksum { file: "f".into() },
            ManagedError::ChecksumMismatch,
            ManagedError::Cancelled,
            ManagedError::NoTar,
            ManagedError::Unpack { detail: "d".into() },
            ManagedError::Files(io::Error::other("full")),
            ManagedError::NotManaged { path: "p".into() },
        ];
        for error in errors {
            let message = error.to_string();
            assert!(message.ends_with('.') && message.len() > 40, "{message}");
        }
    }

    #[test]
    fn progress_is_tagged_by_phase() {
        let json = serde_json::to_string(&Progress::Downloading {
            received: 5,
            total: None,
        })
        .unwrap();
        assert_eq!(json, r#"{"phase":"downloading","received":5,"total":null}"#);
    }

    #[test]
    #[ignore = "downloads about 50 MB from nodejs.org; run by hand"]
    fn installs_the_real_lts_from_nodejs_org() {
        let t = Temp::new("real");
        let executable = install_lts(&t.0, &|_| {}, &no_cancel()).unwrap();
        let output = Command::new(&executable).arg("--version").output().unwrap();
        let version = String::from_utf8_lossy(&output.stdout).trim().to_string();
        println!("installed {version} at {}", executable.display());
        assert!(version.starts_with('v'), "{version}");
        assert_eq!(executables(&t.0), std::slice::from_ref(&executable));
        remove(&t.0, &executable).unwrap();
        assert!(executables(&t.0).is_empty());
    }
}
