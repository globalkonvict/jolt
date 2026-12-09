---
status: accepted
date: 2026-12-09
decision-makers: orchestrator
---

# 0030: Suggest packages from the npm registry's public search endpoint

## Context and Problem Statement

The packages panel installs a package only by its exact name, which people often do not know. The owner asked for package search "without an API": no account, no key, and nothing paid. The privacy rule allows only network calls the user starts (BUILD_BRIEF section 2), and the window's Content Security Policy allows no network access of its own.

## Decision Drivers

- No account, key or new dependency.
- Works with every runtime Jolt supports, including Bun and Deno.
- The user starts every request, and only what they typed is sent.
- Smallest correct solution.

## Considered Options

- The npm registry's public search endpoint, `https://registry.npmjs.org/-/v1/search`, asked from Rust with the HTTPS client Jolt already has (ureq, ADR 0022).
- `npm search --json`, run like an install.
- The npms.io API.

## Decision Outcome

Chosen option: the registry's public endpoint, because it needs no key, answers in JSON with the name, latest version and description, and needs no package manager. `jolt_core::search` asks it with the query URL-encoded, at most ten results, no redirects and an 8-second limit. The window reaches it only through the `search_packages` command, so the Content Security Policy is unchanged.

The panel searches the last name in the add field, without any `@version`, once the user has paused typing for 300 ms and only when it has at least two characters. A reply for an older word is dropped. Choosing a match fills in the name; nothing is installed until the user presses Install. The panel's footnote says that typed names are searched on registry.npmjs.org.

### Consequences

- Good, because search works on every runtime, with no key and no new dependency.
- Good, because only the typed name leaves the computer, and only while the user types it.
- Bad, because the address is fixed: a private registry set in `.npmrc` is not searched. Installs still use the package manager's own registry setting, so a private package installs when typed in full.

### Confirmation

Unit tests in `crates/jolt-core/src/search.rs` (parsing, and no request for an empty or over-long query) and `apps/desktop/src/packages/PackageSearch.test.tsx` (the pause, dropped stale replies, keyboard). The e2e test "the add field suggests packages from npm" runs against the browser preview's offline list.

## Pros and Cons of the Options

### The registry's public endpoint

- Good, because it is the source `npm search` itself uses, and it needs no key.
- Bad, because it ignores a registry set in `.npmrc`.

### `npm search --json`

- Good, because it follows the user's npm configuration.
- Bad, because it needs npm: Bun and Deno have no search command, so a Bun-only machine would get none.
- Bad, because starting a process for each pause in typing is slow.

### npms.io

- Bad, because its index has not been kept up to date, so new packages and versions would be missing.

## More Information

Revisit if users ask for private-registry search: read the registry from `.npmrc` then.
