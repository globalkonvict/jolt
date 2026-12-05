---
status: accepted
date: 2026-12-04
decision-makers: orchestrator
---

# 0010: Repository tooling: Biome, markdownlint, cargo tools, and zero-dependency scripts

## Context and Problem Statement

`pnpm verify` must run format, lint, type-check, tests, docs checks (links, missing docs, Markdown lint, API reference build), licence checks and a commit lint (BUILD_BRIEF sections 9 and 10). Each could pull in a dependency. We need the smallest set of tools that does the job.

## Decision Drivers

- Fewer dependencies (BUILD_BRIEF section 9.3).
- `pnpm verify` works offline, so link checks must not fetch URLs.
- Tools must be MIT-compatible and run on Linux, macOS and Windows.

## Considered Options

- One tool per concern from the npm ecosystem (ESLint, Prettier, commitlint with husky, markdown-link-check, license-checker)
- A small set of multi-purpose tools plus short in-repo scripts

## Decision Outcome

Chosen option: "a small set of multi-purpose tools plus short in-repo scripts".

| Concern                                                    | Tool                                                         | Why                                                                                                                     |
| ---------------------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| JS, TS, JSON, Markdown format and JS/TS lint               | Biome                                                        | One dependency replaces ESLint and Prettier.                                                                            |
| Markdown rules                                             | markdownlint-cli2                                            | Biome formats Markdown but does not lint document structure.                                                            |
| Rust format, lint, docs                                    | rustfmt, clippy, rustdoc with `-D warnings`                  | Ship with the toolchain; `#![deny(missing_docs)]` makes missing docs an error.                                          |
| TS API reference and missing TSDoc                         | TypeDoc with validation (from M1)                            | Builds the reference and fails on undocumented exports.                                                                 |
| Type-check                                                 | TypeScript 6.0.x                                             | TypeScript 7 (the native port) is current, but TypeDoc 0.28 supports TypeScript up to 6.0. Move to 7 when TypeDoc does. |
| Rust licences and sources                                  | cargo-deny (`licenses bans sources`)                         | Standard tool; advisories run in CI because they need the network.                                                      |
| Rust coverage                                              | cargo-llvm-cov                                               | Line coverage from the same test run.                                                                                   |
| Workflow lint                                              | actionlint                                                   | We cannot run GitHub Actions locally.                                                                                   |
| Verify runner, link check, npm licence policy, commit lint | Short Node scripts in `scripts/` (node:test for their tests) | Each is under 120 lines; dependencies would be larger than the code.                                                    |

Required external tools (cargo-deny, cargo-llvm-cov, actionlint) are not installable with `pnpm install`. When one is missing, its verify row fails with the install command; it never passes silently. `docs/STACK.md` lists them.

### Consequences

- Good, because the npm dev dependency tree is four direct packages. (Amended 2026-12-05 after the M6 consistency read: TypeDoc made it five at the root; the desktop app's own packages are in `apps/desktop/package.json`.)
- Good, because each in-repo script is readable in a few minutes and tested.
- Bad, because Biome's Markdown support is young: without `markdown.parser.frontmatter: true` in `biome.json` it breaks YAML front matter (seen on 2026-12-04 with the ADR files). Keep that setting.
- Bad, because the link checker only checks relative links and anchors. External links are not verified; a networked check can be added to CI later (roadmap).

### Confirmation

`pnpm verify` runs every tool above and prints one row per check.
