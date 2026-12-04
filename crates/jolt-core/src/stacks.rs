//! Points error stacks at the user's code instead of the instrumented module.
//!
//! Why it exists: the runtime reports positions in `run-<id>.mjs`, the
//! transformed file in Jolt's private folder. Users must see their own file
//! name, line and column (BUILD_BRIEF section 6.2).
//! Talks to: nothing; callers pass the transform's position lookup as `map`.
//! Node.js and Deno write module positions as `file://` URLs, Bun as plain paths.

use crate::protocol::{ErrorInfo, Event, Preview};
use std::path::Path;

/// Looks up the original 1-based (line, column) for a 1-based position in the module.
pub type PositionMap<'a> = &'a dyn Fn(u32, u32) -> Option<(u32, u32)>;

/// Rewrites every `<module>:<line>:<column>` in `stack` to `<filename>:<line>:<column>`
/// in the user's code, and returns the new text and the first mapped position.
/// Positions `map` cannot place are left as they were.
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
    (text, first.map(|(_, position)| position))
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
/// `file://` URL with spaces percent-encoded as `pathToFileURL` does. The URL
/// comes first so the plain path inside it is not matched twice.
fn references(module: &Path) -> Vec<String> {
    let path = module.to_string_lossy().to_string();
    let slashed = path.replace('\\', "/");
    let rooted = if slashed.starts_with('/') {
        slashed
    } else {
        format!("/{slashed}")
    };
    vec![format!("file://{}", rooted.replace(' ', "%20")), path]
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
            "TypeError: boom\n    at f (scratch.ts:14:8)\n    at scratch.ts:19:4\n    at node:internal/x:1:1"
        );
        assert_eq!(first, Some((14, 8)));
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
        assert_eq!(refs[0], "file:///C:/Users/A%20B/run-1.mjs");
        assert_eq!(refs[1], r"C:\Users\A B\run-1.mjs");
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
