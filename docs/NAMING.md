# Naming

"Jolt" is a working name (BUILD_BRIEF section 1). Choosing the final name is a human decision (section 14); this page gives the facts.

## How to rename

Every user-visible name, the bundle identifier and all URLs live in [`product.json`](../product.json). Edit that one file and rebuild. Internal names that users do not see (crate names `jolt-*`, the workspace package name, Rust module paths) can stay; renaming them is optional clean-up. The CLI binary name is set in `crates/jolt-cli/Cargo.toml` (`[[bin]] name`) and should be changed together with `cliName` in `product.json`.

## Availability check

Checked 2026-12-04 by querying the npm registry (`npm view <name>`), the crates.io API, and the GitHub users API. "Taken" means a package, crate or GitHub account with that exact name exists. This is not a trademark search; the owner should run one before deciding.

| Name     | npm   | crates.io | GitHub account |
| -------- | ----- | --------- | -------------- |
| jolt     | taken | taken     | taken          |
| jolt-app | free  | free      | free           |
| jolt-cli | taken | free      | free           |

"Jolt" is crowded: the bare name is taken everywhere. It works as a working name but should not ship as is.

## Five alternatives

| Name        | Idea                                            | npm  | crates.io | GitHub account |
| ----------- | ----------------------------------------------- | ---- | --------- | -------------- |
| Jotpad      | A pad you jot code on                           | free | free      | free           |
| Evalpad     | Says exactly what it does                       | free | free      | free           |
| Besideline  | Results beside each line, the signature element | free | free      | free           |
| Scratchline | A scratchpad, line by line                      | free | free      | taken          |
| Tryline     | Try a line, see the result                      | free | free      | taken          |

Also checked and taken on at least two registries: margin, marginal, linewise, runlet, runnel, sidenote, inlay, voltpad (GitHub), tracepad (npm and GitHub).

## Not yet decided

- Final product name and domain (human-only, BUILD_BRIEF section 14).
- Bundle identifier: `dev.jolt.desktop` is a placeholder; it should be the reverse of a domain the owner controls.
- URLs in `product.json` use the reserved `.example` domain so nothing points at a real site by accident.
