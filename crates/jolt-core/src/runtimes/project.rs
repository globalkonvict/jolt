//! Reads which runtime version a project asks for and picks a matching install.
//!
//! Why it exists: in project mode the version in `.nvmrc`, `.tool-versions`,
//! `package.json` and friends beats the default runtime (BUILD_BRIEF section 5.1).
//! Detection already lists what version managers installed, so "resolving"
//! means choosing the newest detected runtime that fits the request.
//! Talks to: the file system (project files only) and `Installed` from detection.

use super::{Installed, Support, Version};
use serde::Serialize;
use std::path::Path;
use ts_rs::TS;

/// What a project asks for: which runtime, which versions, and the file that said so.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "ipc.ts")]
pub struct ProjectRuntime {
    /// `node`, `bun` or `deno`.
    pub runtime: String,
    /// The version or range, as written in the file.
    pub range: String,
    /// The file that asked, such as `.nvmrc`.
    pub source: String,
}

/// Reads what `folder` asks for, first match wins: `.nvmrc`, `.node-version`,
/// `.tool-versions`, `package.json` `volta`, then `package.json` `engines`.
/// Only `folder` itself is read. `None` when nothing is asked or files cannot be read.
pub fn project_runtime(folder: &Path) -> Option<ProjectRuntime> {
    let ask = |runtime: &str, range: &str, source: &str| {
        let range = range.trim();
        (!range.is_empty()).then(|| ProjectRuntime {
            runtime: runtime.into(),
            range: range.into(),
            source: source.into(),
        })
    };
    for name in [".nvmrc", ".node-version"] {
        let text = std::fs::read_to_string(folder.join(name)).unwrap_or_default();
        let line = text
            .lines()
            .map(str::trim)
            .find(|l| !l.is_empty() && !l.starts_with('#'));
        if let Some(found) = line.and_then(|l| ask("node", l, name)) {
            return Some(found);
        }
    }
    let tools = std::fs::read_to_string(folder.join(".tool-versions")).unwrap_or_default();
    let tool_version = |names: &[&str]| {
        tools.lines().find_map(|line| {
            let mut words = line.split('#').next()?.split_whitespace();
            names.contains(&words.next()?).then(|| words.next())?
        })
    };
    for (names, runtime) in [
        (&["nodejs", "node"][..], "node"),
        (&["bun"], "bun"),
        (&["deno"], "deno"),
    ] {
        // asdf's `system` means "whatever is installed", which asks for nothing.
        let wanted = tool_version(names).filter(|v| *v != "system");
        if let Some(found) = wanted.and_then(|v| ask(runtime, v, ".tool-versions")) {
            return Some(found);
        }
    }
    let json: serde_json::Value =
        serde_json::from_str(&std::fs::read_to_string(folder.join("package.json")).ok()?).ok()?;
    let sections = [
        ("volta", "node"),
        ("volta", "bun"),
        ("engines", "node"),
        ("engines", "bun"),
        ("engines", "deno"),
    ];
    sections.iter().find_map(|(section, runtime)| {
        let range = json.get(section)?.get(runtime)?.as_str()?;
        ask(runtime, range, "package.json")
    })
}

/// The newest supported runtime in `installed` that is `request.runtime` and fits its range.
pub fn choose<'a>(installed: &'a [Installed], request: &ProjectRuntime) -> Option<&'a Installed> {
    installed
        .iter()
        .filter(|i| {
            i.id == request.runtime
                && i.support == Support::Supported
                && satisfies(i.version, &request.range)
        })
        .max_by_key(|i| i.version)
}

/// Whether `version` satisfies `range`: prefixes (`20`, `20.x`), comparators,
/// `^`, `~`, hyphen ranges and `||`. Anything not understood is false.
// shortcut: `lts/<name>` means any even major, codenames are not mapped (no
// network, no table to keep current); upgrade if a name table is ever worth keeping.
pub fn satisfies(version: Version, range: &str) -> bool {
    range
        .split("||")
        .any(|alt| alternative(version, alt.trim()))
}

/// A version with only the leading parts given: `20.11` is `[20, 11]`.
/// `x`, `X` and `*` end the parts, so `20.x` is `[20]`.
fn partial(text: &str) -> Option<Vec<u32>> {
    let text = text.strip_prefix(['v', 'V']).unwrap_or(text);
    let mut parts = Vec::new();
    for word in text.split('.') {
        if matches!(word, "x" | "X" | "*") {
            break;
        }
        parts.push(word.parse().ok()?);
    }
    (parts.len() <= 3).then_some(parts)
}

fn alternative(version: Version, alt: &str) -> bool {
    let lower = alt.to_ascii_lowercase();
    // npm reads an empty alternative (`18 ||`) as any version.
    if lower.is_empty() {
        return true;
    }
    if matches!(lower.as_str(), "latest" | "node" | "stable") {
        return true;
    }
    if lower.starts_with("lts/") {
        return version.major.is_multiple_of(2);
    }
    if let Some((low, high)) = alt.split_once(" - ") {
        let (Some(low), Some(high)) = (partial(low.trim()), partial(high.trim())) else {
            return false;
        };
        return at_least(version, &low) && prefix(version, high.len()) <= high;
    }
    // `>= 1.2` is allowed: an operator alone joins the word after it.
    let mut checks = Vec::new();
    let mut op = String::new();
    for word in alt.split_whitespace() {
        if word.chars().all(|c| "<>=^~".contains(c)) {
            op.push_str(word);
        } else {
            checks.push(comparator(version, &format!("{op}{word}")));
            op.clear();
        }
    }
    !checks.is_empty() && op.is_empty() && checks.iter().all(|&ok| ok)
}

/// The first `n` parts of `v`.
fn prefix(v: Version, n: usize) -> Vec<u32> {
    [v.major, v.minor, v.patch][..n].to_vec()
}

/// `v` is at or above `p` with missing parts as zero.
fn at_least(v: Version, p: &[u32]) -> bool {
    let mut padded = p.to_vec();
    padded.resize(3, 0);
    prefix(v, 3) >= padded
}

fn comparator(v: Version, word: &str) -> bool {
    let split = word.find(|c: char| !"<>=^~".contains(c)).unwrap_or(0);
    let (op, rest) = word.split_at(split);
    let Some(p) = partial(rest) else { return false };
    let n = p.len();
    match op {
        "" | "=" => prefix(v, n) == p,
        ">=" => at_least(v, &p),
        // `>20` means 21 or later, so the comparison is on the parts given.
        ">" => prefix(v, n) > p,
        "<" => !at_least(v, &p),
        "<=" => prefix(v, n) <= p,
        "~" => at_least(v, &p) && prefix(v, n.min(2)) == p[..n.min(2)],
        "^" => {
            // Fixed up to and including the first non-zero part (npm's caret rule).
            let fixed = p
                .iter()
                .position(|&x| x != 0)
                .unwrap_or(n.saturating_sub(1));
            at_least(v, &p) && prefix(v, (fixed + 1).min(n)) == p[..(fixed + 1).min(n)]
        }
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    fn v(major: u32, minor: u32, patch: u32) -> Version {
        Version::new(major, minor, patch)
    }

    #[test]
    fn range_forms() {
        let cases: &[(&str, Version, bool)] = &[
            ("20", v(20, 5, 1), true),
            ("v20", v(21, 0, 0), false),
            ("20.11", v(20, 11, 3), true),
            ("20.11", v(20, 12, 0), false),
            ("20.11.1", v(20, 11, 1), true),
            ("20.11.1", v(20, 11, 2), false),
            ("20.x", v(20, 9, 0), true),
            ("x", v(1, 0, 0), true),
            ("*", v(1, 0, 0), true),
            ("latest", v(1, 0, 0), true),
            ("node", v(1, 0, 0), true),
            ("stable", v(1, 0, 0), true),
            ("lts/*", v(22, 1, 0), true),
            ("lts/iron", v(23, 1, 0), false),
            (">=18", v(18, 0, 0), true),
            (">=18", v(17, 9, 9), false),
            (">18", v(18, 9, 9), false),
            (">18", v(19, 0, 0), true),
            (">18.2.0", v(18, 2, 1), true),
            ("<=20", v(20, 9, 9), true),
            ("<=20", v(21, 0, 0), false),
            ("<20", v(19, 9, 9), true),
            ("<20", v(20, 0, 0), false),
            ("=20.1.0", v(20, 1, 0), true),
            (">=18 <20", v(19, 1, 0), true),
            (">=18 <20", v(20, 1, 0), false),
            (">= 18 < 20", v(19, 1, 0), true),
            ("^1.2.3", v(1, 9, 0), true),
            ("^1.2.3", v(1, 2, 2), false),
            ("^1.2.3", v(2, 0, 0), false),
            ("^0.2.3", v(0, 2, 9), true),
            ("^0.2.3", v(0, 3, 0), false),
            ("^0.0.3", v(0, 0, 3), true),
            ("^0.0.3", v(0, 0, 4), false),
            ("^18", v(18, 5, 0), true),
            ("~1.2.3", v(1, 2, 9), true),
            ("~1.2.3", v(1, 3, 0), false),
            ("~1.2.3", v(1, 2, 2), false),
            ("~1", v(1, 9, 0), true),
            ("1.2.3 - 2.3.4", v(2, 3, 4), true),
            ("1.2.3 - 2.3.4", v(2, 3, 5), false),
            ("1.2.3 - 2.3.4", v(1, 2, 2), false),
            ("16 - 18", v(18, 9, 0), true),
            ("^16 || ^18", v(18, 1, 0), true),
            ("^16 || ^18", v(17, 1, 0), false),
            ("", v(1, 0, 0), true),
            ("18 ||", v(1, 0, 0), true),
            ("banana", v(1, 0, 0), false),
            (">=", v(1, 0, 0), false),
            ("1.2.3.4", v(1, 2, 3), false),
            ("system", v(1, 0, 0), false),
        ];
        for (range, version, want) in cases {
            assert_eq!(satisfies(*version, range), *want, "{range} vs {version}");
        }
    }

    /// A unique temporary folder, removed when dropped.
    struct Temp(PathBuf);
    impl Temp {
        fn new(name: &str) -> Temp {
            let dir =
                std::env::temp_dir().join(format!("jolt-project-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&dir);
            std::fs::create_dir_all(&dir).unwrap();
            Temp(dir)
        }
        fn file(&self, name: &str, text: &str) -> &Temp {
            std::fs::write(self.0.join(name), text).unwrap();
            self
        }
    }
    impl Drop for Temp {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    fn read(t: &Temp) -> Option<(String, String, String)> {
        project_runtime(&t.0).map(|p| (p.runtime, p.range, p.source))
    }

    fn want(runtime: &str, range: &str, source: &str) -> Option<(String, String, String)> {
        Some((runtime.into(), range.into(), source.into()))
    }

    #[test]
    fn files_are_read_in_order() {
        let t = Temp::new("order");
        assert_eq!(read(&t), None);
        t.file(
            "package.json",
            r#"{"engines":{"deno":"2","bun":"1.2","node":">=18"}}"#,
        );
        assert_eq!(read(&t), want("node", ">=18", "package.json"));
        t.file(
            "package.json",
            r#"{"engines":{"deno":"2","bun":"1.2"},"volta":{"node":"20.1.0"}}"#,
        );
        assert_eq!(read(&t), want("node", "20.1.0", "package.json"));
        t.file("package.json", r#"{"engines":{"deno":"2","bun":"1.2"}}"#);
        assert_eq!(read(&t), want("bun", "1.2", "package.json"));
        t.file("package.json", r#"{"engines":{"deno":"2"}}"#);
        assert_eq!(read(&t), want("deno", "2", "package.json"));
        t.file(
            ".tool-versions",
            "python 3.12\ndeno 1.46 # comment\nbun 1.2.0\n",
        );
        assert_eq!(read(&t), want("bun", "1.2.0", ".tool-versions"));
        t.file(".tool-versions", "nodejs 20.11.1 18.0.0\nbun 1.2.0\n");
        assert_eq!(read(&t), want("node", "20.11.1", ".tool-versions"));
        // `system` asks for nothing, so the next runtime on the list is read.
        t.file(".tool-versions", "nodejs system\nbun 1.2.0\n");
        assert_eq!(read(&t), want("bun", "1.2.0", ".tool-versions"));
        t.file(".tool-versions", "nodejs 20.11.1 18.0.0\nbun 1.2.0\n");
        t.file(".node-version", "\n# note\nv22.1.0\n");
        assert_eq!(read(&t), want("node", "v22.1.0", ".node-version"));
        t.file(".nvmrc", "lts/*\n");
        assert_eq!(read(&t), want("node", "lts/*", ".nvmrc"));
    }

    #[test]
    fn unreadable_or_malformed_files_give_none() {
        let t = Temp::new("bad");
        t.file(".nvmrc", "  \n");
        t.file(".tool-versions", "nodejs\n# only a comment\n");
        t.file("package.json", "{ not json");
        assert_eq!(read(&t), None);
        t.file("package.json", r#"{"engines":{"node":18},"volta":"x"}"#);
        assert_eq!(read(&t), None);
        std::fs::remove_file(t.0.join(".nvmrc")).unwrap();
        std::fs::create_dir(t.0.join(".node-version")).unwrap();
        assert_eq!(read(&t), None);
        assert_eq!(project_runtime(&t.0.join("missing")), None);
    }

    fn installed(id: &'static str, version: Version, support: Support) -> Installed {
        Installed {
            id,
            name: id,
            version,
            path: PathBuf::from(format!("/x/{id}-{version}")),
            found_by: "test".into(),
            support,
        }
    }

    #[test]
    fn choose_picks_newest_matching_supported() {
        let old = Support::TooOld {
            minimum: v(22, 12, 0),
        };
        let list = [
            installed("node", v(22, 12, 1), Support::Supported),
            installed("node", v(20, 1, 0), old.clone()),
            installed("node", v(22, 14, 0), Support::Supported),
            installed("node", v(24, 0, 0), Support::Supported),
            installed("bun", v(22, 99, 0), Support::Supported),
        ];
        let ask = |runtime: &str, range: &str| ProjectRuntime {
            runtime: runtime.into(),
            range: range.into(),
            source: ".nvmrc".into(),
        };
        assert_eq!(
            choose(&list, &ask("node", "22")).unwrap().version,
            v(22, 14, 0)
        );
        assert_eq!(
            choose(&list, &ask("node", ">=22")).unwrap().version,
            v(24, 0, 0)
        );
        assert_eq!(
            choose(&list, &ask("node", "^22.12.0")).unwrap().version,
            v(22, 14, 0)
        );
        assert!(choose(&list, &ask("node", "20")).is_none());
        assert!(choose(&list, &ask("node", "26")).is_none());
        assert_eq!(choose(&list, &ask("bun", "x")).unwrap().id, "bun");
        assert!(choose(&list, &ask("deno", "x")).is_none());
    }
}
