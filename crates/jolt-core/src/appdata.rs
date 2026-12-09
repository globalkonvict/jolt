//! The app's own files in its data folder: settings, session, environment
//! variables and user themes.
//!
//! Why it exists: settings and the session must survive a restart in files a
//! person can read and edit, and a crash mid-write must never leave half a file
//! (ADR 0021). The schema lives in the frontend; this module only reads and
//! writes whole files, and only the names it knows.
//! Talks to: the file system. Called by the desktop app's Tauri commands;
//! `snippets` shares its error type and atomic write.

use serde::Serialize;
use std::fmt;
use std::fs::{self, OpenOptions};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use ts_rs::TS;

/// The files the frontend may load and save by name.
/// `session.unreadable.json` keeps a session.json that could not be fully restored.
pub const APP_FILES: [&str; 4] = [
    "settings.json",
    "session.json",
    "env.json",
    "session.unreadable.json",
];
/// The ones that can hold environment values, so only the user may read them.
const PRIVATE_FILES: [&str; 3] = ["session.json", "env.json", "session.unreadable.json"];
/// Theme files larger than this are skipped: a theme is a few hundred tokens.
const MAX_THEME_BYTES: u64 = 256 * 1024;
/// Font files larger than this are refused: one font file is a few megabytes at most.
const MAX_FONT_BYTES: u64 = 16 * 1024 * 1024;
/// The font formats a theme folder may bring (ADR 0031).
const FONT_EXTENSIONS: [&str; 4] = ["woff2", "woff", "ttf", "otf"];

/// A file operation that failed, with what to do about it.
#[derive(Debug)]
pub enum FileError {
    /// A name outside the allowed set; a bug in the caller, not the user's doing.
    NotAllowed(String),
    /// A file chosen as a `.env` file that is not named like one.
    NotAnEnvFile(PathBuf),
    /// A theme font path that is not a font file one folder down in the themes folder.
    NotAFontFile(String),
    /// Reading or writing failed.
    Io {
        /// The file involved.
        path: PathBuf,
        /// What the system said.
        source: io::Error,
    },
}

impl fmt::Display for FileError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            FileError::NotAllowed(name) => write!(
                f,
                "\"{name}\" is not a file name this folder accepts. Use a plain name ending in .ts, .tsx, .js, .jsx, .mjs or .mts."
            ),
            FileError::NotAnEnvFile(path) => write!(
                f,
                "{} is not a .env file. Choose a file named .env, .env.<something> or <something>.env.",
                path.display()
            ),
            FileError::NotAFontFile(path) => write!(
                f,
                "\"{path}\" is not a font file in a theme folder. Put fonts next to the theme's theme.json, end their names in .woff2, .woff, .ttf or .otf, and keep each under 16 MB."
            ),
            FileError::Io { path, source } => write!(
                f,
                "Could not use {}: {source}. Check that the folder exists and you can write to it.",
                path.display()
            ),
        }
    }
}

impl std::error::Error for FileError {}

/// Wraps an I/O error with the path it happened on.
pub(crate) fn io_error(path: &Path) -> impl FnOnce(io::Error) -> FileError + '_ {
    move |source| FileError::Io {
        path: path.to_path_buf(),
        source,
    }
}

/// A theme file from the user's themes folder, as text for the frontend to check.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "ipc.ts")]
pub struct UserTheme {
    /// File name, such as `solarized.json`.
    pub file: String,
    /// The file's text.
    pub text: String,
}

/// Where the app keeps things, for settings to show and for defaults.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "ipc.ts")]
pub struct AppPaths {
    /// The data folder: settings, session, packages, managed runtimes.
    pub data: String,
    /// Where users drop theme files.
    pub themes: String,
    /// The default snippets folder, `<Documents>/<product> Snippets`.
    pub snippets: String,
}

/// Reads a `.env` file the user chose. Only files named like one (`.env`,
/// `.env.local`, `dev.env`) are read, so this cannot become a general file reader.
pub fn read_env_file(path: &Path) -> Result<String, FileError> {
    let name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or_default();
    if !(name.starts_with(".env") || name.ends_with(".env")) {
        return Err(FileError::NotAnEnvFile(path.to_path_buf()));
    }
    fs::read_to_string(path).map_err(io_error(path))
}

/// The app's data folder.
#[derive(Debug, Clone)]
pub struct AppData {
    root: PathBuf,
}

impl AppData {
    /// The data folder at `root`; nothing is created until something is saved.
    pub fn new(root: PathBuf) -> AppData {
        AppData { root }
    }

    /// The folder itself.
    pub fn root(&self) -> &Path {
        &self.root
    }

    /// Where users drop theme files.
    pub fn themes_dir(&self) -> PathBuf {
        self.root.join("themes")
    }

    /// The text of the app file `name`, or `None` if it was never saved.
    pub fn load(&self, name: &str) -> Result<Option<String>, FileError> {
        let path = self.path_of(name)?;
        match fs::read_to_string(&path) {
            Ok(text) => Ok(Some(text)),
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
            Err(e) => Err(io_error(&path)(e)),
        }
    }

    /// Replaces the app file `name` with `text`, atomically.
    pub fn save(&self, name: &str, text: &str) -> Result<(), FileError> {
        let path = self.path_of(name)?;
        fs::create_dir_all(&self.root).map_err(io_error(&self.root))?;
        write_atomic(&path, text, PRIVATE_FILES.contains(&name)).map_err(io_error(&path))
    }

    /// Every readable `.json` file in the themes folder, and the `theme.json`
    /// of every theme folder in it (ADR 0031), sorted by name. The folder is
    /// created so people can find it.
    pub fn user_themes(&self) -> Vec<UserTheme> {
        let dir = self.themes_dir();
        let _ = fs::create_dir_all(&dir);
        let mut themes: Vec<UserTheme> = fs::read_dir(&dir)
            .into_iter()
            .flatten()
            .flatten()
            .filter_map(|e| {
                let name = e.file_name().into_string().ok()?;
                let (file, path) = if e.path().is_dir() {
                    (format!("{name}/theme.json"), e.path().join("theme.json"))
                } else {
                    (name, e.path())
                };
                let json = path.extension().is_some_and(|x| x == "json");
                let small = fs::metadata(&path).is_ok_and(|m| m.len() <= MAX_THEME_BYTES);
                (json && small && !file.starts_with('.')).then_some(())?;
                Some(UserTheme {
                    file,
                    text: fs::read_to_string(&path).ok()?,
                })
            })
            .collect();
        themes.sort_by(|a, b| a.file.cmp(&b.file));
        themes
    }

    /// A font file from a theme folder. `path` is `<folder>/<file>`: one level
    /// down in the themes folder, a font extension, a plain file (not a link),
    /// so the window cannot read anything else through this.
    pub fn theme_font(&self, path: &str) -> Result<Vec<u8>, FileError> {
        let refused = || FileError::NotAFontFile(path.to_string());
        let (folder, file) = path.split_once('/').ok_or_else(refused)?;
        let plain = |p: &str| !p.is_empty() && !p.starts_with('.') && !p.contains(['/', '\\', ':']);
        let font = Path::new(file)
            .extension()
            .and_then(|x| x.to_str())
            .is_some_and(|x| FONT_EXTENSIONS.contains(&x.to_ascii_lowercase().as_str()));
        if !plain(folder) || !plain(file) || !font {
            return Err(refused());
        }
        let full = self.themes_dir().join(folder).join(file);
        let meta = fs::symlink_metadata(&full).map_err(io_error(&full))?;
        if !meta.is_file() || meta.len() > MAX_FONT_BYTES {
            return Err(refused());
        }
        fs::read(&full).map_err(io_error(&full))
    }

    fn path_of(&self, name: &str) -> Result<PathBuf, FileError> {
        if APP_FILES.contains(&name) {
            Ok(self.root.join(name))
        } else {
            Err(FileError::NotAllowed(name.into()))
        }
    }
}

/// Writes `text` to a temporary file beside `path`, flushes it to disk and
/// renames it over `path`, so a crash leaves the old file or the new one,
/// never half of either. `private` makes the file readable by its owner only.
pub fn write_atomic(path: &Path, text: &str, private: bool) -> io::Result<()> {
    // Each write has its own temporary file: two saves of one file can overlap,
    // since commands run on several threads, and must not truncate each other's.
    static NEXT: AtomicU64 = AtomicU64::new(0);
    let n = NEXT.fetch_add(1, Ordering::Relaxed);
    let name = path.file_name().unwrap_or_default().to_string_lossy();
    let temp = path.with_file_name(format!(".{name}.{}.{n}.tmp", std::process::id()));
    let mut options = OpenOptions::new();
    options.write(true).create(true).truncate(true);
    #[cfg(unix)]
    if private {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    // Windows: files in the user's app data folder are already private to them.
    #[cfg(not(unix))]
    let _ = private;
    let result = options.open(&temp).and_then(|mut file| {
        file.write_all(text.as_bytes())?;
        file.sync_all()
    });
    match result.and_then(|()| fs::rename(&temp, path)) {
        Ok(()) => Ok(()),
        Err(e) => {
            let _ = fs::remove_file(&temp);
            Err(e)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn data() -> (AppData, PathBuf) {
        let root =
            std::env::temp_dir().join(format!("jolt-appdata-{}", crate::protocol::new_nonce()));
        (AppData::new(root.join("data")), root)
    }

    #[test]
    fn files_round_trip_and_a_missing_one_is_none() {
        let (data, root) = data();
        assert_eq!(data.load("settings.json").unwrap(), None);
        data.save("settings.json", "{\"a\":1}").unwrap();
        data.save("settings.json", "{\"a\":2}").unwrap();
        assert_eq!(
            data.load("settings.json").unwrap().as_deref(),
            Some("{\"a\":2}")
        );
        // Only the file itself is left; the temporary one was renamed away.
        let names: Vec<_> = fs::read_dir(data.root())
            .unwrap()
            .flatten()
            .map(|e| e.file_name())
            .collect();
        assert_eq!(names, ["settings.json"]);
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn only_known_names_are_accepted() {
        let (data, _) = data();
        for name in ["../secrets", "other.json", "/etc/passwd", ""] {
            assert!(
                matches!(data.load(name), Err(FileError::NotAllowed(_))),
                "{name}"
            );
            assert!(
                matches!(data.save(name, "x"), Err(FileError::NotAllowed(_))),
                "{name}"
            );
        }
        assert!(!data.root().exists(), "a refused save creates nothing");
    }

    #[cfg(unix)]
    #[test]
    fn files_that_can_hold_secrets_are_private() {
        use std::os::unix::fs::PermissionsExt;
        let (data, root) = data();
        for name in PRIVATE_FILES {
            data.save(name, "{}").unwrap();
        }
        for name in PRIVATE_FILES {
            let mode = fs::metadata(data.root().join(name))
                .unwrap()
                .permissions()
                .mode();
            assert_eq!(mode & 0o777, 0o600, "{name}");
        }
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn overlapping_saves_of_one_file_never_mix() {
        let (data, root) = data();
        let texts: Vec<String> = (0..8).map(|i| i.to_string().repeat(100_000)).collect();
        std::thread::scope(|scope| {
            for text in &texts {
                let data = &data;
                scope.spawn(move || data.save("session.json", text).unwrap());
            }
        });
        let saved = data.load("session.json").unwrap().unwrap();
        assert!(texts.contains(&saved), "a mix of two saves");
        let names: Vec<_> = fs::read_dir(data.root()).unwrap().flatten().collect();
        assert_eq!(names.len(), 1, "temporary files left behind");
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_failed_write_leaves_no_temporary_file() {
        let (data, root) = data();
        fs::create_dir_all(data.root().join("settings.json")).unwrap(); // a folder in the way
        assert!(data.save("settings.json", "{}").is_err());
        let names: Vec<_> = fs::read_dir(data.root())
            .unwrap()
            .flatten()
            .map(|e| e.file_name())
            .collect();
        assert_eq!(names, ["settings.json"]);
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn user_themes_are_json_files_in_name_order() {
        let (data, root) = data();
        assert!(data.user_themes().is_empty());
        assert!(
            data.themes_dir().is_dir(),
            "the folder is created for people to find"
        );
        fs::write(data.themes_dir().join("b.json"), "{}").unwrap();
        fs::write(data.themes_dir().join("a.json"), "{\"name\":\"A\"}").unwrap();
        fs::write(data.themes_dir().join("notes.txt"), "no").unwrap();
        let files: Vec<_> = data.user_themes().into_iter().map(|t| t.file).collect();
        assert_eq!(files, ["a.json", "b.json"]);
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn theme_folders_list_their_theme_json() {
        let (data, root) = data();
        let neon = data.themes_dir().join("neon");
        fs::create_dir_all(&neon).unwrap();
        fs::create_dir_all(data.themes_dir().join("empty")).unwrap();
        fs::create_dir_all(data.themes_dir().join(".hidden")).unwrap();
        fs::write(data.themes_dir().join(".hidden/theme.json"), "{}").unwrap();
        fs::write(neon.join("theme.json"), "{\"name\":\"Neon\"}").unwrap();
        fs::write(data.themes_dir().join("a.json"), "{}").unwrap();
        let files: Vec<_> = data.user_themes().into_iter().map(|t| t.file).collect();
        assert_eq!(files, ["a.json", "neon/theme.json"]);
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn theme_fonts_are_read_only_from_theme_folders() {
        let (data, root) = data();
        let neon = data.themes_dir().join("neon");
        fs::create_dir_all(&neon).unwrap();
        fs::write(neon.join("Neon.woff2"), b"wOF2").unwrap();
        fs::write(neon.join("notes.txt"), "no").unwrap();
        fs::write(root.join("settings.json"), "{}").unwrap();
        assert_eq!(data.theme_font("neon/Neon.woff2").unwrap(), b"wOF2");
        for bad in [
            "Neon.woff2",
            "neon/notes.txt",
            "../settings.json",
            "neon/../../settings.json",
            "../neon/Neon.woff2",
            ".hidden/x.ttf",
            "neon/sub/x.ttf",
            "neon/x.ttf:stream",
        ] {
            let error = data.theme_font(bad).unwrap_err();
            assert!(
                matches!(error, FileError::NotAFontFile(_)),
                "{bad}: {error}"
            );
        }
        assert!(matches!(
            data.theme_font("neon/Missing.ttf"),
            Err(FileError::Io { .. })
        ));
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(root.join("settings.json"), neon.join("link.ttf")).unwrap();
            assert!(
                data.theme_font("neon/link.ttf").is_err(),
                "links are not followed"
            );
        }
        let text = FileError::NotAFontFile("x".into()).to_string();
        assert!(text.contains(".woff2"), "{text}");
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn only_env_files_are_read_as_env_files() {
        let (_, root) = data();
        fs::create_dir_all(&root).unwrap();
        for name in [".env", ".env.local", "dev.env"] {
            fs::write(root.join(name), "A=1").unwrap();
            assert_eq!(read_env_file(&root.join(name)).unwrap(), "A=1", "{name}");
        }
        fs::write(root.join("id_rsa"), "secret").unwrap();
        let refused = read_env_file(&root.join("id_rsa")).unwrap_err();
        assert!(refused.to_string().contains("not a .env file"), "{refused}");
        assert!(read_env_file(&root.join(".env.missing")).is_err());
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn errors_say_what_to_do() {
        let text = FileError::NotAllowed("x".into()).to_string();
        assert!(text.contains("plain name"), "{text}");
        let text = io_error(Path::new("/x"))(io::Error::other("disk full")).to_string();
        assert!(
            text.contains("disk full") && text.contains("Check that the folder exists"),
            "{text}"
        );
    }
}
