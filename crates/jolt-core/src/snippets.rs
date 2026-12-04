//! Snippets: plain code files in a folder the user can see and version with git.
//!
//! Why it exists: BUILD_BRIEF section 3.2 asks for saved snippets as ordinary
//! files, with search, insert, import and export (ADR 0021). Search happens in
//! the frontend over what `list` returns; this module only touches files, and
//! only plain names with a code extension inside the given folder.
//! Talks to: the file system, through `appdata`'s atomic write. Called by the
//! desktop app's Tauri commands.

use crate::appdata::{FileError, io_error, write_atomic};
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use ts_rs::TS;

/// Extensions a snippet may have; also the import dialog's filter.
pub const EXTENSIONS: [&str; 6] = ["ts", "tsx", "js", "jsx", "mjs", "mts"];
/// Files larger than this are listed without their text: a snippet is short.
const MAX_TEXT_BYTES: u64 = 256 * 1024;

/// One snippet file.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "ipc.ts")]
pub struct Snippet {
    /// File name, such as `fetch-json.ts`.
    pub name: String,
    /// The code, or `None` when the file is too large or unreadable.
    pub text: Option<String>,
}

/// Every snippet in `folder`, sorted by name. A missing folder has none.
pub fn list(folder: &Path) -> Result<Vec<Snippet>, FileError> {
    let entries = match fs::read_dir(folder) {
        Ok(entries) => entries,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(e) => return Err(io_error(folder)(e)),
    };
    let mut snippets: Vec<Snippet> = entries
        .flatten()
        .filter(|e| e.file_type().is_ok_and(|t| t.is_file()))
        .filter_map(|e| {
            let name = e.file_name().into_string().ok().filter(|n| valid(n))?;
            let small = e.metadata().is_ok_and(|m| m.len() <= MAX_TEXT_BYTES);
            let text = small.then(|| fs::read_to_string(e.path()).ok()).flatten();
            Some(Snippet { name, text })
        })
        .collect();
    snippets.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(snippets)
}

/// Saves `text` as the snippet `name`, creating the folder if needed.
pub fn save(folder: &Path, name: &str, text: &str) -> Result<(), FileError> {
    let path = path_of(folder, name)?;
    fs::create_dir_all(folder).map_err(io_error(folder))?;
    write_atomic(&path, text, false).map_err(io_error(&path))
}

/// Deletes the snippet `name`.
pub fn remove(folder: &Path, name: &str) -> Result<(), FileError> {
    let path = path_of(folder, name)?;
    fs::remove_file(&path).map_err(io_error(&path))
}

/// Copies the file at `source` into the folder and returns its snippet name.
/// An existing snippet of the same name is kept; the copy gets `-2`, `-3`, ….
pub fn import(folder: &Path, source: &Path) -> Result<String, FileError> {
    let name = source
        .file_name()
        .and_then(|n| n.to_str())
        .filter(|n| valid(n))
        .ok_or_else(|| FileError::NotAllowed(source.display().to_string()))?;
    let text = fs::read_to_string(source).map_err(io_error(source))?;
    let free = free_name(folder, name);
    save(folder, &free, &text)?;
    Ok(free)
}

/// Copies the snippet `name` to `destination`, a path the user chose.
pub fn export(folder: &Path, name: &str, destination: &Path) -> Result<(), FileError> {
    let path = path_of(folder, name)?;
    // Copying a file onto itself empties it, so choosing the snippet's own file is a no-op.
    if let (Ok(from), Ok(to)) = (fs::canonicalize(&path), fs::canonicalize(destination))
        && from == to
    {
        return Ok(());
    }
    fs::copy(&path, destination).map_err(io_error(destination))?;
    Ok(())
}

/// A plain file name (no folder parts, not hidden) with a code extension.
pub fn valid(name: &str) -> bool {
    // Separators of every platform are refused, so a name means the same everywhere.
    let plain = !name.contains(['/', '\\', ':'])
        && Path::new(name).file_name().and_then(|n| n.to_str()) == Some(name);
    let extension = Path::new(name).extension().and_then(|x| x.to_str());
    plain && !name.starts_with('.') && extension.is_some_and(|x| EXTENSIONS.contains(&x))
}

fn path_of(folder: &Path, name: &str) -> Result<PathBuf, FileError> {
    if valid(name) {
        Ok(folder.join(name))
    } else {
        Err(FileError::NotAllowed(name.into()))
    }
}

fn free_name(folder: &Path, name: &str) -> String {
    let path = Path::new(name);
    let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or(name);
    let extension = path.extension().and_then(|x| x.to_str()).unwrap_or("ts");
    std::iter::once(name.to_string())
        .chain((2..).map(|n| format!("{stem}-{n}.{extension}")))
        .find(|candidate| !folder.join(candidate).exists())
        .unwrap_or_else(|| name.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn folder() -> PathBuf {
        std::env::temp_dir().join(format!("jolt-snippets-{}", crate::protocol::new_nonce()))
    }

    #[test]
    fn names_must_be_plain_code_files() {
        for good in ["a.ts", "fetch json.tsx", "x.mjs", "b.js"] {
            assert!(valid(good), "{good}");
        }
        for bad in [
            "../a.ts",
            "a/b.ts",
            ".hidden.ts",
            "a.txt",
            "a",
            "",
            "C:\\a.ts",
            "a.ts/",
        ] {
            assert!(!valid(bad), "{bad}");
        }
    }

    #[test]
    fn save_list_and_remove() {
        let dir = folder();
        assert_eq!(list(&dir).unwrap(), []);
        save(&dir, "b.ts", "2").unwrap();
        save(&dir, "a.js", "1").unwrap();
        fs::write(dir.join("notes.md"), "not a snippet").unwrap();
        let names: Vec<_> = list(&dir)
            .unwrap()
            .into_iter()
            .map(|s| (s.name, s.text))
            .collect();
        assert_eq!(
            names,
            [
                ("a.js".into(), Some("1".into())),
                ("b.ts".into(), Some("2".into()))
            ]
        );
        remove(&dir, "a.js").unwrap();
        assert_eq!(list(&dir).unwrap().len(), 1);
        assert!(matches!(
            save(&dir, "../x.ts", ""),
            Err(FileError::NotAllowed(_))
        ));
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn import_keeps_existing_snippets_and_export_copies_out() {
        let dir = folder();
        let outside = folder();
        fs::create_dir_all(&outside).unwrap();
        let source = outside.join("tool.ts");
        fs::write(&source, "new").unwrap();
        save(&dir, "tool.ts", "old").unwrap();
        assert_eq!(import(&dir, &source).unwrap(), "tool-2.ts");
        assert_eq!(fs::read_to_string(dir.join("tool.ts")).unwrap(), "old");
        assert_eq!(fs::read_to_string(dir.join("tool-2.ts")).unwrap(), "new");
        assert!(import(&dir, &outside.join("missing.ts")).is_err());
        assert!(matches!(
            import(&dir, &outside.join("a.txt")),
            Err(FileError::NotAllowed(_))
        ));
        let copy = outside.join("copy.ts");
        export(&dir, "tool-2.ts", &copy).unwrap();
        assert_eq!(fs::read_to_string(copy).unwrap(), "new");
        // The save dialog can pick the snippet's own file; it must keep its text.
        export(&dir, "tool-2.ts", &dir.join("tool-2.ts")).unwrap();
        assert_eq!(fs::read_to_string(dir.join("tool-2.ts")).unwrap(), "new");
        fs::remove_dir_all(dir).unwrap();
        fs::remove_dir_all(outside).unwrap();
    }

    #[test]
    fn large_files_are_listed_without_text() {
        let dir = folder();
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("big.ts"), "x".repeat(MAX_TEXT_BYTES as usize + 1)).unwrap();
        assert_eq!(list(&dir).unwrap()[0].text, None);
        fs::remove_dir_all(dir).unwrap();
    }
}
