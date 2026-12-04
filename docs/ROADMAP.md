# Roadmap

Work that is planned but not done, each with a one-line reason (BUILD_BRIEF section 0, rule 3). Code TODOs must link to an entry here.

## Planned by milestone

- **M1 — Engine without UI:** done (see `PROGRESS.md`).
- **M2 — App shell:** Tauri app, editor, aligned results, browser-preview mode.
- **M3 to M8:** see `BUILD_BRIEF.md` section 15.

## Deferred items

| Item                                                               | Reason                                                                                                                  |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| External link checking in CI                                       | `pnpm verify` stays offline; a networked link check can run in CI only.                                                 |
| Release workflow (`.github/workflows/release.yml`)                 | Needs the Tauri app (M2); written in M8 with the release guide.                                                         |
| `THIRD_PARTY_NOTICES.md` generation                                | Written once the shipped dependency set exists (M6 to M8).                                                              |
| Expand paging past 100 items in a collection                       | `expand` shows one more level, not later items; the M2 results UI decides how paging looks.                             |
| JSX automatic-runtime import listed in `imports`                   | Package installs arrive in M3; until then `react/jsx-runtime` needs no install prompt.                                  |
| UNC paths (`\\server\share`) in relative imports                   | Treated like Unix paths (shortcut in `file_url.rs`); handle when users report network shares.                           |
| Nesting limit in the transform                                     | 512 MiB stack covers about 100,000 levels (shortcut in `jolt-transform` `lib.rs`); add a limit if real code gets close. |
| Supervisor-side watchdog for a busy runner whose parent was killed | The harness watchdog cannot run while user code spins; ADR 0016 limit, revisit with the M2 app lifecycle.               |
| Console calls with tens of thousands of arguments                  | `console.log(...hugeArray)` can still exceed the 1 MiB line limit; rare, revisit with M2 results rendering.             |
