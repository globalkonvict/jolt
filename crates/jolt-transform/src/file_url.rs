//! Resolves a relative specifier such as `./util.ts` against a folder, giving an
//! absolute path or a `file://` URL.
//!
//! Why it exists: Jolt runs the user's code from a temporary file, so relative
//! imports must point at the folder the user chose instead (rule 7 of T-004).
//! It is a few lines of string handling rather than a URL crate, so it works the
//! same on every OS: a path that starts with a drive letter is a Windows path.
//! Talks to: `imports`, which rewrites specifiers with it.

use std::fmt::Write;
use std::path::Path;

/// True for Windows drive paths such as `C:\x` or `C:/x`.
pub(crate) fn is_windows_path(path: &str) -> bool {
    let b = path.as_bytes();
    b.len() >= 3 && b[0].is_ascii_alphabetic() && b[1] == b':' && matches!(b[2], b'\\' | b'/')
}

/// Joins `spec` onto `base_dir` (which should be absolute) and removes `.` and
/// `..` segments. Windows results use backslashes, others forward slashes.
///
/// shortcut: UNC paths (`\\server\share`) are treated like Unix paths; handle
/// them if users report scratchpads on network shares.
pub(crate) fn resolve(base_dir: &Path, spec: &str) -> String {
    let base = base_dir.to_string_lossy();
    let windows = is_windows_path(&base);
    let (root, rest) = if windows {
        base.split_at(2)
    } else {
        ("", &*base)
    };
    let mut segments: Vec<&str> = Vec::new();
    let base_segments = rest.split(|c| c == '/' || (windows && c == '\\'));
    for segment in base_segments.chain(spec.split('/')) {
        match segment {
            "" | "." => {}
            ".." => {
                segments.pop();
            }
            _ => segments.push(segment),
        }
    }
    let separator = if windows { "\\" } else { "/" };
    format!("{root}{separator}{}", segments.join(separator))
}

/// The `file://` URL for an absolute path made by [`resolve`], percent-encoding
/// every byte that is not safe in a URL path.
pub(crate) fn file_url(path: &str) -> String {
    let windows = is_windows_path(path);
    // A Windows path has no leading slash, so it needs a third one: file:///C:/x.
    let mut url = String::from(if windows { "file:///" } else { "file://" });
    for byte in path.bytes() {
        match byte {
            b'\\' if windows => url.push('/'),
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' => url.push(byte as char),
            b'-' | b'.' | b'_' | b'~' | b'/' | b':' | b'@' | b'!' | b'$' | b'&' | b'\'' => {
                url.push(byte as char);
            }
            b'(' | b')' | b'*' | b'+' | b',' | b';' | b'=' => url.push(byte as char),
            _ => {
                let _ = write!(url, "%{byte:02X}");
            }
        }
    }
    url
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolves_and_normalises_unix_paths() {
        let base = Path::new("/home/ana/project");
        assert_eq!(resolve(base, "./util.ts"), "/home/ana/project/util.ts");
        assert_eq!(resolve(base, "../lib/./a.js"), "/home/ana/lib/a.js");
        assert_eq!(resolve(Path::new("/"), "../../x.js"), "/x.js");
        assert_eq!(resolve(Path::new("/a/b/"), "./c"), "/a/b/c");
    }

    #[test]
    fn resolves_windows_drive_paths() {
        let base = Path::new(r"C:\Users\Ana\project");
        assert_eq!(resolve(base, "./util.ts"), r"C:\Users\Ana\project\util.ts");
        assert_eq!(resolve(base, "../../x/y.js"), r"C:\Users\x\y.js");
        assert_eq!(resolve(Path::new("d:/work"), "./a.js"), r"d:\work\a.js");
    }

    #[test]
    fn builds_file_urls() {
        assert_eq!(file_url("/home/ana/util.ts"), "file:///home/ana/util.ts");
        assert_eq!(
            file_url(r"C:\Users\Ana\util.ts"),
            "file:///C:/Users/Ana/util.ts"
        );
    }

    #[test]
    fn percent_encodes_unsafe_bytes() {
        assert_eq!(
            file_url("/my files/a#1?.ts"),
            "file:///my%20files/a%231%3F.ts"
        );
        assert_eq!(file_url("/100%/é.ts"), "file:///100%25/%C3%A9.ts");
        // On Unix a backslash is part of a file name, not a separator.
        assert_eq!(file_url(r"/a\b"), "file:///a%5Cb");
    }

    #[test]
    fn recognises_windows_paths() {
        assert!(is_windows_path(r"C:\x"));
        assert!(is_windows_path("z:/x"));
        assert!(!is_windows_path("/x"));
        assert!(!is_windows_path("C:"));
        assert!(!is_windows_path("node:fs"));
    }
}
