//! Converts Oxc's byte offsets into the line and column numbers people see.
//!
//! Why it exists: Oxc spans are UTF-8 byte offsets, but editors and JavaScript
//! stack traces count lines from 1 and columns in UTF-16 code units from 1.
//! Every position Jolt reports goes through [`LineIndex`]; generated positions
//! go back to the user's code through [`lookup`].
//! Talks to: `lib.rs` (diagnostics and source-map lookups), `instrument` and `imports`.

/// Where each line of one source text starts.
pub(crate) struct LineIndex<'s> {
    source: &'s str,
    /// Byte offset of the first character of each line; `starts[0]` is 0.
    starts: Vec<u32>,
}

impl<'s> LineIndex<'s> {
    /// Indexes `source`. Line breaks are the ECMAScript ones (`\n`, `\r\n`, `\r`,
    /// U+2028, U+2029), which is also what Oxc's source maps and V8 count.
    pub(crate) fn new(source: &'s str) -> Self {
        let mut starts = vec![0];
        let mut chars = source.char_indices().peekable();
        while let Some((i, c)) = chars.next() {
            let ends_line = match c {
                // The `\n` of a `\r\n` pair ends the line, not the `\r`.
                '\r' => chars.peek().is_none_or(|&(_, next)| next != '\n'),
                '\n' | '\u{2028}' | '\u{2029}' => true,
                _ => false,
            };
            if ends_line {
                starts.push((i + c.len_utf8()) as u32);
            }
        }
        LineIndex { source, starts }
    }

    /// The 1-based line that contains byte `offset`.
    pub(crate) fn line(&self, offset: u32) -> u32 {
        // Never 0: `starts[0]` is 0, which is <= every offset.
        self.starts.partition_point(|&start| start <= offset) as u32
    }

    /// The 1-based line and 1-based UTF-16 column of byte `offset`.
    pub(crate) fn line_col(&self, offset: u32) -> (u32, u32) {
        let line = self.line(offset);
        let start = self.starts[line as usize - 1] as usize;
        let end = (offset as usize).min(self.source.len());
        let before = self.source.get(start..end).unwrap_or_default();
        (line, before.encode_utf16().count() as u32 + 1)
    }
}

/// One source-map segment. All numbers are 0-based, as in the source map itself.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct Mapping {
    /// Line and UTF-16 column in the generated code.
    pub generated: (u32, u32),
    /// Line and UTF-16 column in the user's code.
    pub original: (u32, u32),
}

/// Finds the original 0-based (line, column) for a 0-based generated position.
///
/// Uses the last segment at or before `column` on the same generated line, or
/// the line's first segment when `column` comes before all of them. `mappings`
/// must be sorted by generated position, which codegen guarantees because it
/// records segments as it prints.
pub(crate) fn lookup(mappings: &[Mapping], line: u32, column: u32) -> Option<(u32, u32)> {
    let after = mappings.partition_point(|m| m.generated <= (line, column));
    let before = after.checked_sub(1).and_then(|i| mappings.get(i));
    before
        .filter(|m| m.generated.0 == line)
        .or_else(|| mappings.get(after).filter(|m| m.generated.0 == line))
        .map(|m| m.original)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn counts_every_ecmascript_line_break() {
        let index = LineIndex::new("a\nb\r\nc\rd\u{2028}e\u{2029}f");
        let lines: Vec<u32> = [0, 2, 5, 7, 11, 15]
            .iter()
            .map(|&o| index.line(o))
            .collect();
        assert_eq!(lines, [1, 2, 3, 4, 5, 6]);
        // The `\n` of `\r\n` still belongs to line 2.
        assert_eq!(index.line(4), 2);
    }

    #[test]
    fn columns_count_utf16_code_units() {
        // `é` is 2 bytes and 1 unit; `😀` is 4 bytes and 2 units.
        let source = "x\né😀y";
        let index = LineIndex::new(source);
        let y = source.find('y').unwrap() as u32;
        assert_eq!(index.line_col(y), (2, 4));
        assert_eq!(index.line_col(0), (1, 1));
    }

    #[test]
    fn offsets_past_the_end_or_inside_a_character_do_not_panic() {
        let index = LineIndex::new("é");
        assert_eq!(index.line_col(1), (1, 1));
        assert_eq!(index.line_col(99), (1, 2));
    }

    #[test]
    fn lookup_uses_the_nearest_segment_on_the_same_line() {
        let m = |g: (u32, u32), o: (u32, u32)| Mapping {
            generated: g,
            original: o,
        };
        let mappings = [m((0, 4), (3, 0)), m((0, 10), (3, 6)), m((2, 0), (5, 0))];
        assert_eq!(lookup(&mappings, 0, 12), Some((3, 6)));
        assert_eq!(lookup(&mappings, 0, 4), Some((3, 0)));
        assert_eq!(lookup(&mappings, 0, 0), Some((3, 0)));
        assert_eq!(lookup(&mappings, 1, 0), None);
        assert_eq!(lookup(&mappings, 2, 7), Some((5, 0)));
        assert_eq!(lookup(&[], 0, 0), None);
    }
}
