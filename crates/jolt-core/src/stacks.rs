//! Points error stacks at the user's code instead of the instrumented module.
//!
//! Why it exists: the runtime reports positions in `run-<id>.mjs`, the
//! transformed file in Jolt's private folder. Users must see their own file
//! name, line and column (BUILD_BRIEF section 6.2).
//! Talks to: nothing; callers pass the transform's position lookup as `map`.
//! Node.js and Deno write module positions as `file://` URLs, Bun as plain paths.

use crate::protocol::{ErrorInfo, Event, Preview};
use std::fmt::Write;
use std::path::Path;

/// Looks up the original 1-based (line, column) for a 1-based position in the module.
pub type PositionMap<'a> = &'a dyn Fn(u32, u32) -> Option<(u32, u32)>;

/// Rewrites every `<module>:<line>:<column>` in `stack` to `<filename>:<line>:<column>`
/// in the user's code, and returns the new text and the first mapped position.
/// Positions `map` cannot place are left as they were. Frames below the user's
/// outermost frame (the module loader and Jolt's harness) are dropped: they are
/// how Jolt runs the code, not part of it.
pub fn map_stack(
    stack: &str,
    module: &Path,
    filename: &str,
    map: PositionMap,
) -> (String, Option<(u32, u32)>) {
    let mut text = stack.to_string();
    let mut first: Option<(usize, (u32, u32))> = None;
    for reference in references(module) {
        let mut from = 0;
        while let Some(found) = text[from..].find(&reference) {
            let start = from + found;
            let after = start + reference.len();
            let Some((line, column, end)) = position_after(&text, after) else {
                from = after;
                continue;
            };
            let Some(original) = map(line, column) else {
                from = end;
                continue;
            };
            let replacement = format!("{filename}:{}:{}", original.0, original.1);
            text.replace_range(start..end, &replacement);
            if first.is_none_or(|(at, _)| start < at) {
                first = Some((start, original));
            }
            from = start + replacement.len();
        }
    }
    if first.is_some() {
        text = drop_frames_below_user_code(&text, filename);
    }
    (text, first.map(|(_, position)| position))
}

/// Removes the `at …` lines after the last one that points into the user's file,
/// as long as everything after it is such a frame.
fn drop_frames_below_user_code(stack: &str, filename: &str) -> String {
    let lines: Vec<&str> = stack.lines().collect();
    let marker = format!("{filename}:");
    let Some(last) = lines.iter().rposition(|line| line.contains(&marker)) else {
        return stack.to_string();
    };
    let below = &lines[last + 1..];
    if below
        .iter()
        .all(|line| line.trim_start().starts_with("at "))
    {
        lines[..=last].join("\n")
    } else {
        stack.to_string()
    }
}

/// Maps an error's stack and fills its `line` and `column`.
pub fn map_error(error: &mut ErrorInfo, module: &Path, filename: &str, map: PositionMap) {
    if let Some(stack) = &error.stack {
        let (text, first) = map_stack(stack, module, filename, map);
        error.stack = Some(text);
        if let Some((line, column)) = first {
            (error.line, error.column) = (Some(line), Some(column));
        }
    }
}

/// Maps every error inside a value preview, at any depth.
pub fn map_preview(preview: &mut Preview, module: &Path, filename: &str, map: PositionMap) {
    let walk = |inner: &mut Preview| map_preview(inner, module, filename, map);
    match preview {
        Preview::Error { error } => map_error(error, module, filename, map),
        Preview::Array { items, .. }
        | Preview::TypedArray { items, .. }
        | Preview::Set { items, .. } => {
            items.iter_mut().for_each(walk);
        }
        Preview::Object { entries, .. } => {
            entries.iter_mut().for_each(|entry| walk(&mut entry.value))
        }
        Preview::Map { entries, .. } => {
            for entry in entries {
                walk(&mut entry.key);
                walk(&mut entry.value);
            }
        }
        Preview::Promise {
            value: Some(value), ..
        } => walk(value),
        _ => {}
    }
}

/// Maps every position an event carries: errors, and errors inside values and console arguments.
pub fn map_event(event: &mut Event, module: &Path, filename: &str, map: PositionMap) {
    match event {
        Event::Error { error, .. } => map_error(error, module, filename, map),
        Event::Value { value, .. } | Event::Expanded { value, .. } => {
            map_preview(value, module, filename, map)
        }
        Event::Console { args, .. } => args
            .iter_mut()
            .for_each(|arg| map_preview(arg, module, filename, map)),
        _ => {}
    }
}

/// The ways a runtime may write the module's location: a plain path, and the
/// `file://` URL with spaces percent-encoded as `pathToFileURL` does, each for
/// the path as given and for its real path. Node.js and Bun report the real
/// path, which differs when the temporary folder is a symlink (on macOS,
/// `/var` is `/private/var`). Longest first, so a path is never matched inside
/// a longer form of itself.
fn references(module: &Path) -> Vec<String> {
    let mut paths = vec![module.to_string_lossy().to_string()];
    // The folder, not the file: the module may already be removed when a late event is mapped.
    if let (Some(folder), Some(name)) = (module.parent(), module.file_name())
        && let Ok(real) = folder.canonicalize()
    {
        let real = real.join(name).to_string_lossy().to_string();
        // Windows canonical paths carry a `\\?\` prefix that runtimes never print.
        paths.push(real.trim_start_matches(r"\\?\").to_string());
    }
    let mut refs: Vec<String> = paths
        .into_iter()
        .flat_map(|path| {
            let slashed = path.replace('\\', "/");
            let rooted = if slashed.starts_with('/') {
                slashed
            } else {
                format!("/{slashed}")
            };
            // Node.js encodes every byte but letters, digits and a few marks; Deno only
            // what URLs must; Bun prints the plain path. A user name like `José` differs.
            [
                percent_encode(&rooted, |b| {
                    b.is_ascii_alphanumeric() || b"-._!$&'()*+,;=:@/".contains(&b)
                }),
                percent_encode(&rooted, |b| {
                    b.is_ascii_graphic() && !b"\"#<>?`{}%".contains(&b)
                }),
                path,
            ]
        })
        .collect();
    refs.sort_by_key(|r| std::cmp::Reverse(r.len()));
    refs.dedup();
    refs
}

/// `file://` and `path`, with every byte that `keep` refuses written as `%XX`.
fn percent_encode(path: &str, keep: fn(u8) -> bool) -> String {
    let mut url = String::from("file://");
    for byte in path.bytes() {
        if keep(byte) {
            url.push(char::from(byte));
        } else {
            let _ = write!(url, "%{byte:02X}");
        }
    }
    url
}

/// Reads `:<line>:<column>` at `at`, returning the numbers and where they end.
fn position_after(text: &str, at: usize) -> Option<(u32, u32, usize)> {
    let rest = text[at..].strip_prefix(':')?;
    let line_len = rest
        .find(|c: char| !c.is_ascii_digit())
        .unwrap_or(rest.len());
    let line = rest[..line_len].parse().ok()?;
    let rest = rest[line_len..].strip_prefix(':')?;
    let column_len = rest
        .find(|c: char| !c.is_ascii_digit())
        .unwrap_or(rest.len());
    let column = rest[..column_len].parse().ok()?;
    Some((line, column, at + 1 + line_len + 1 + column_len))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::Entry;

    const MODULE: &str = "/tmp/jolt-1/run-1.mjs";

    fn shift(line: u32, column: u32) -> Option<(u32, u32)> {
        (line != 99).then_some((line - 1, column + 1))
    }

    #[test]
    fn maps_node_and_deno_urls_and_bun_paths() {
        let stack = "TypeError: boom\n    at f (file:///tmp/jolt-1/run-1.mjs:15:7)\n    at /tmp/jolt-1/run-1.mjs:20:3\n    at node:internal/x:1:1";
        let (text, first) = map_stack(stack, Path::new(MODULE), "scratch.ts", &shift);
        assert_eq!(
            text,
            "TypeError: boom\n    at f (scratch.ts:14:8)\n    at scratch.ts:19:4"
        );
        assert_eq!(first, Some((14, 8)));
    }

    #[test]
    fn frames_above_user_code_and_other_text_below_it_stay() {
        let stack = "Error: x\n    at JSON.parse (<anonymous>)\n    at /tmp/jolt-1/run-1.mjs:5:1\n  [cause]: Error: y\n    at node:internal/x:1:1";
        let (text, _) = map_stack(stack, Path::new(MODULE), "a.js", &shift);
        assert_eq!(
            text,
            "Error: x\n    at JSON.parse (<anonymous>)\n    at a.js:4:2\n  [cause]: Error: y\n    at node:internal/x:1:1"
        );
    }

    #[cfg(unix)]
    #[test]
    fn the_real_path_behind_a_symlinked_folder_is_mapped() {
        let base = std::env::temp_dir().join(format!("jolt-stacks-{}", std::process::id()));
        let real = base.join("real");
        std::fs::create_dir_all(&real).unwrap();
        let link = base.join("link");
        let _ = std::fs::remove_file(&link);
        std::os::unix::fs::symlink(&real, &link).unwrap();
        let real_module = real.canonicalize().unwrap().join("run-1.mjs");
        let stack = format!("Error: x\n    at file://{}:2:1", real_module.display());
        let (text, first) = map_stack(&stack, &link.join("run-1.mjs"), "a.js", &shift);
        std::fs::remove_dir_all(&base).unwrap();
        assert_eq!(text, "Error: x\n    at a.js:1:2");
        assert_eq!(first, Some((1, 2)));
    }

    #[test]
    fn unmapped_and_malformed_positions_stay() {
        let stack = "at file:///tmp/jolt-1/run-1.mjs:99:1\nat /tmp/jolt-1/run-1.mjs:x\nat /tmp/jolt-1/run-1.mjs:4:2";
        let (text, first) = map_stack(stack, Path::new(MODULE), "a.js", &shift);
        assert_eq!(
            text,
            "at file:///tmp/jolt-1/run-1.mjs:99:1\nat /tmp/jolt-1/run-1.mjs:x\nat a.js:3:3"
        );
        assert_eq!(first, Some((3, 3)));
    }

    #[test]
    fn urls_with_spaces_and_windows_paths() {
        let refs = references(Path::new(r"C:\Users\A B\run-1.mjs"));
        assert!(refs.contains(&"file:///C:/Users/A%20B/run-1.mjs".to_string()));
        assert!(refs.contains(&r"C:\Users\A B\run-1.mjs".to_string()));
    }

    #[test]
    fn urls_as_each_runtime_prints_them() {
        // Printed by Node.js 26, Deno 2.9 and Bun 1.4 for the same file.
        let refs = references(Path::new("/Users/José #1/x[a]^~.mjs"));
        for printed in [
            "file:///Users/Jos%C3%A9%20%231/x%5Ba%5D%5E%7E.mjs",
            "file:///Users/Jos%C3%A9%20%231/x[a]^~.mjs",
            "/Users/José #1/x[a]^~.mjs",
        ] {
            assert!(
                refs.contains(&printed.to_string()),
                "{printed} not in {refs:?}"
            );
        }
    }

    #[test]
    fn errors_inside_values_are_mapped() {
        let error = ErrorInfo {
            name: "Error".into(),
            message: "x".into(),
            stack: Some("Error: x\n    at /tmp/jolt-1/run-1.mjs:3:1".into()),
            line: None,
            column: None,
        };
        let mut preview = Preview::Object {
            constructor: None,
            entries: vec![Entry {
                key: "e".into(),
                value: Preview::Error { error },
            }],
            handle: None,
        };
        map_preview(&mut preview, Path::new(MODULE), "a.js", &shift);
        let Preview::Object { entries, .. } = preview else {
            unreachable!()
        };
        let Preview::Error { error } = &entries[0].value else {
            unreachable!()
        };
        assert_eq!((error.line, error.column), (Some(2), Some(2)));
        assert_eq!(error.stack.as_deref(), Some("Error: x\n    at a.js:2:2"));
    }
}
