---
status: accepted
date: 2026-12-04
decision-makers: orchestrator
---

# 0014: The magic comment is a trailing `//?`

## Context and Problem Statement

A trailing marker on a line reports that line's value even where Jolt would not report it on its own, such as inside a function or a loop (BUILD_BRIEF section 3.1). The syntax must not collide with normal comments.

## Decision Drivers

- Short to type at the end of a line.
- Never triggered by a comment someone wrote for another reason.
- Exact, so the transform needs no heuristics.

## Considered Options

- `//?` (a line comment whose text, trimmed, is exactly `?`)
- `//=>`
- `// @jolt` or another word marker

## Decision Outcome

Chosen option: "`//?`", because it is two keystrokes after `//`, and a line comment that consists of nothing but a question mark has no other common use.

The rule: a line is marked when it ends with a line comment whose text, after trimming spaces, is exactly `?`. So `//?` and `// ?` match; `//??`, `//? why is this slow` and `/* ? */` do not. On a marked line, the first statement that starts on that line is reported, at any depth: an expression statement's value, each initialised variable in a declaration, or a `return` value. A marked line with nothing to report produces a warning, not an error. Logpoints from the editor gutter (M2) use the same rule without the comment.

### Consequences

- Good, because the rule fits in one sentence and has an exact test.
- Bad, because `//=>`, which some tools use, is not recognised; users coming from those tools must learn `//?`. The shortcuts reference (M3) states it.

### Confirmation

Unit tests in `jolt-transform` cover each matching and non-matching form.

## Pros and Cons of the Options

### `//=>`

- Good, because familiar from other tools.
- Bad, because people write `// => result` in ordinary comments and documentation examples, so it would trigger by accident.

### A word marker such as `// @jolt`

- Good, because unambiguous.
- Bad, because long to type on every line, and it ties source files to the product name, which may change (`docs/NAMING.md`).
