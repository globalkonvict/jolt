//! Turns value previews into one-line text for the terminal.
//!
//! Why it exists: `jolt run` prints each line's result beside the code, so a
//! value must fit on one line and read the way JavaScript developers expect
//! (close to Node.js's `util.inspect`).
//! Talks to: `jolt_core::protocol::Preview`, produced by the harness.

use jolt_core::protocol::{FunctionFlavor, Preview, PromiseState};

/// How a string at the top level is shown.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Strings {
    /// In quotes, as a value (`"abc"`).
    Quoted,
    /// As it is, as `console.log` prints its arguments (`abc`).
    Raw,
}

/// Formats a preview on one line. Strings nested inside containers are always quoted.
pub fn preview(value: &Preview, strings: Strings) -> String {
    match value {
        Preview::String { value, .. } if strings == Strings::Raw => one_line(value),
        _ => inner(value),
    }
}

/// Formats `console` arguments the way `console.log` joins them.
pub fn console_args(args: &[Preview]) -> String {
    args.iter()
        .map(|arg| preview(arg, Strings::Raw))
        .collect::<Vec<_>>()
        .join(" ")
}

fn inner(value: &Preview) -> String {
    match value {
        Preview::Undefined => "undefined".into(),
        Preview::Null => "null".into(),
        Preview::Boolean { value } => value.to_string(),
        Preview::Number { value } => value.clone(),
        Preview::Bigint { value } => format!("{value}n"),
        Preview::String { value, length } => {
            let more = (*length as usize).saturating_sub(value.encode_utf16().count());
            let cut = if more > 0 {
                format!("… {more} more characters")
            } else {
                String::new()
            };
            format!("{:?}{cut}", value)
        }
        Preview::Symbol { description } => {
            format!("Symbol({})", description.as_deref().unwrap_or(""))
        }
        Preview::Function { name, flavor } => function(name, *flavor),
        Preview::Array { length, items, .. } => {
            list("", "[", "]", items.iter().map(inner), items.len(), *length)
        }
        Preview::TypedArray {
            constructor,
            length,
            items,
            ..
        } => {
            let prefix = format!("{constructor}({length}) ");
            list(
                &prefix,
                "[",
                "]",
                items.iter().map(inner),
                items.len(),
                *length,
            )
        }
        Preview::Object {
            constructor,
            entries,
            handle,
        } => {
            let prefix = match constructor.as_deref() {
                None => "[Object: null prototype] ".to_string(),
                Some("Object") => String::new(),
                Some(name) => format!("{name} "),
            };
            let mut parts: Vec<String> = entries
                .iter()
                .map(|e| format!("{}: {}", key(&e.key), inner(&e.value)))
                .collect();
            if handle.is_some() {
                parts.push("…".into()); // An object's full key count is unknown here.
            }
            let shown = parts.len();
            list(&prefix, "{", "}", parts.into_iter(), shown, shown as u32)
        }
        Preview::Map { size, entries, .. } => {
            let parts = entries
                .iter()
                .map(|e| format!("{} => {}", inner(&e.key), inner(&e.value)));
            list(
                &format!("Map({size}) "),
                "{",
                "}",
                parts,
                entries.len(),
                *size,
            )
        }
        Preview::Set { size, items, .. } => list(
            &format!("Set({size}) "),
            "{",
            "}",
            items.iter().map(inner),
            items.len(),
            *size,
        ),
        Preview::Date { iso } => iso.clone().unwrap_or_else(|| "Invalid Date".into()),
        Preview::Regexp { source, flags } => format!("/{source}/{flags}"),
        Preview::Error { error } => format!("{}: {}", error.name, one_line(&error.message)),
        Preview::Promise { state, value } => match (state, value) {
            (PromiseState::Pending, _) => "Promise { <pending> }".into(),
            (PromiseState::Fulfilled, Some(v)) => format!("Promise {{ {} }}", inner(v)),
            (PromiseState::Rejected, Some(v)) => format!("Promise {{ <rejected> {} }}", inner(v)),
            (_, None) => "Promise".into(),
        },
        Preview::Circular => "[Circular]".into(),
        Preview::Truncated { summary, .. } => format!("[{summary}]"),
        Preview::Getter => "[Getter]".into(),
        Preview::Other { description } => format!("[{description}]"),
        // The terminal shows the status line only; the app has the full viewer.
        Preview::Response {
            status,
            status_text,
            url,
            ..
        } => {
            let parts = [status.to_string(), status_text.clone(), url.clone()];
            let shown: Vec<_> = parts.into_iter().filter(|p| !p.is_empty()).collect();
            format!("Response {{ {} }}", shown.join(" "))
        }
    }
}

fn function(name: &str, flavor: FunctionFlavor) -> String {
    let kind = match flavor {
        FunctionFlavor::Plain => "Function",
        FunctionFlavor::Async => "AsyncFunction",
        FunctionFlavor::Generator => "GeneratorFunction",
        FunctionFlavor::AsyncGenerator => "AsyncGeneratorFunction",
        FunctionFlavor::Class => "class",
    };
    match (flavor, name.is_empty()) {
        (FunctionFlavor::Class, true) => "[class (anonymous)]".into(),
        (FunctionFlavor::Class, false) => format!("[class {name}]"),
        (_, true) => format!("[{kind} (anonymous)]"),
        (_, false) => format!("[{kind}: {name}]"),
    }
}

/// Joins container parts, noting how many were left out.
fn list(
    prefix: &str,
    open: &str,
    close: &str,
    parts: impl Iterator<Item = String>,
    shown: usize,
    total: u32,
) -> String {
    let mut parts: Vec<String> = parts.collect();
    let left_out = (total as usize).saturating_sub(shown);
    if left_out > 0 {
        parts.push(format!("… {left_out} more"));
    }
    if parts.is_empty() {
        return format!("{prefix}{open}{close}");
    }
    format!("{prefix}{open} {} {close}", parts.join(", "))
}

/// Object keys are bare when they are identifiers, quoted otherwise.
fn key(name: &str) -> String {
    let mut chars = name.chars();
    let identifier = chars
        .next()
        .is_some_and(|c| c.is_alphabetic() || c == '_' || c == '$')
        && chars.all(|c| c.is_alphanumeric() || c == '_' || c == '$');
    if identifier || name.starts_with("Symbol(") {
        name.to_string()
    } else {
        format!("{name:?}")
    }
}

/// Keeps text on one line, so it cannot break the listing.
fn one_line(text: &str) -> String {
    text.replace('\r', "\\r").replace('\n', "\\n")
}

#[cfg(test)]
mod tests {
    use super::*;
    use jolt_core::protocol::{Entry, ErrorInfo, MapEntry, ResponseBody};

    fn num(n: &str) -> Preview {
        Preview::Number { value: n.into() }
    }

    fn s(v: &str) -> Preview {
        Preview::String {
            value: v.into(),
            length: v.len() as u32,
        }
    }

    #[test]
    fn primitives() {
        assert_eq!(inner(&Preview::Undefined), "undefined");
        assert_eq!(inner(&num("-0")), "-0");
        assert_eq!(inner(&Preview::Bigint { value: "5".into() }), "5n");
        assert_eq!(preview(&s("a\nb"), Strings::Quoted), "\"a\\nb\"");
        assert_eq!(preview(&s("a\nb"), Strings::Raw), "a\\nb");
        assert_eq!(
            inner(&Preview::String {
                value: "ab".into(),
                length: 5
            }),
            "\"ab\"… 3 more characters"
        );
        assert_eq!(inner(&Preview::Symbol { description: None }), "Symbol()");
        let response = |status_text: &str| Preview::Response {
            status: 200,
            status_text: status_text.into(),
            url: "https://example.com/".into(),
            headers: vec![],
            body: ResponseBody::Reading,
        };
        assert_eq!(
            inner(&response("OK")),
            "Response { 200 OK https://example.com/ }"
        );
        assert_eq!(
            inner(&response("")),
            "Response { 200 https://example.com/ }"
        );
        // `new Response('x')` has neither status text nor URL.
        let bare = Preview::Response {
            url: String::new(),
            ..response("")
        };
        assert_eq!(inner(&bare), "Response { 200 }");
    }

    #[test]
    fn containers() {
        let array = Preview::Array {
            length: 4,
            items: vec![num("1"), s("x")],
            handle: Some(1),
        };
        assert_eq!(inner(&array), "[ 1, \"x\", … 2 more ]");
        assert_eq!(
            inner(&Preview::Array {
                length: 0,
                items: vec![],
                handle: None
            }),
            "[]"
        );
        let object = Preview::Object {
            constructor: Some("Point".into()),
            entries: vec![
                Entry {
                    key: "x".into(),
                    value: num("1"),
                },
                Entry {
                    key: "a-b".into(),
                    value: Preview::Circular,
                },
            ],
            handle: None,
        };
        assert_eq!(inner(&object), "Point { x: 1, \"a-b\": [Circular] }");
        let bare = Preview::Object {
            constructor: None,
            entries: vec![],
            handle: None,
        };
        assert_eq!(inner(&bare), "[Object: null prototype] {}");
        let map = Preview::Map {
            size: 1,
            entries: vec![MapEntry {
                key: num("1"),
                value: s("a"),
            }],
            handle: None,
        };
        assert_eq!(inner(&map), "Map(1) { 1 => \"a\" }");
        let typed = Preview::TypedArray {
            constructor: "Uint8Array".into(),
            length: 1,
            items: vec![num("7")],
            handle: None,
        };
        assert_eq!(inner(&typed), "Uint8Array(1) [ 7 ]");
    }

    #[test]
    fn functions_errors_and_promises() {
        assert_eq!(
            inner(&Preview::Function {
                name: "f".into(),
                flavor: FunctionFlavor::Async
            }),
            "[AsyncFunction: f]"
        );
        assert_eq!(
            inner(&Preview::Function {
                name: "".into(),
                flavor: FunctionFlavor::Class
            }),
            "[class (anonymous)]"
        );
        let error = ErrorInfo {
            name: "TypeError".into(),
            message: "boom".into(),
            stack: None,
            line: None,
            column: None,
        };
        assert_eq!(inner(&Preview::Error { error }), "TypeError: boom");
        let settled = Preview::Promise {
            state: PromiseState::Fulfilled,
            value: Some(Box::new(num("5"))),
        };
        assert_eq!(inner(&settled), "Promise { 5 }");
        assert_eq!(console_args(&[s("n is"), num("21")]), "n is 21");
    }
}
