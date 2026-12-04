# Roadmap

Work that is planned but not done, each with a one-line reason (BUILD_BRIEF section 0, rule 3). Code TODOs must link to an entry here.

## Planned by milestone

- **M1 — Engine without UI:** done (see `PROGRESS.md`).
- **M2 — App shell:** done.
- **M3 — Everyday features** and **M4 — Differentiators** follow in this run (ADR 0017).
- **M3 to M8:** see `BUILD_BRIEF.md` section 15.

## Deferred items

| Item                                                               | Reason                                                                                                                                                                                                           |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| External link checking in CI                                       | `pnpm verify` stays offline; a networked link check can run in CI only.                                                                                                                                          |
| Release workflow (`.github/workflows/release.yml`)                 | Needs the Tauri app (M2); written in M8 with the release guide.                                                                                                                                                  |
| `THIRD_PARTY_NOTICES.md` generation                                | Written once the shipped dependency set exists (M6 to M8). Must include the OFL-1.1 font licence (ADR 0018).                                                                                                     |
| Desktop smoke test on macOS                                        | Needs the embedded WebDriver plugins, only prereleases on 2026-12-04 (ADR 0019). Revisit at their stable release.                                                                                                |
| Expand paging past 100 items in a collection                       | The inspector says "… N more not shown"; paging needs an offset in the `expand` command. Planned with M4's rich viewers.                                                                                         |
| JSX automatic-runtime import listed in `imports`                   | Package installs arrive in M3; until then `react/jsx-runtime` needs no install prompt.                                                                                                                           |
| UNC paths (`\\server\share`) in relative imports                   | Treated like Unix paths (shortcut in `file_url.rs`); handle when users report network shares.                                                                                                                    |
| Nesting limit in the transform                                     | 512 MiB stack covers about 100,000 levels (shortcut in `jolt-transform` `lib.rs`); add a limit if real code gets close.                                                                                          |
| Supervisor-side watchdog for a busy runner whose parent was killed | The app stops every runner on exit (M2), but a force-killed app still leaves a spinning runner (ADR 0016).                                                                                                       |
| Timeout for a timer that spins after the run finished              | The timeout ends at `finished` (ADR 0016); catching a busy runner after it needs a heartbeat from the harness, a protocol change. Until then the next run ends it.                                               |
| Packages in a parent folder's `node_modules` (monorepos)           | Project mode links only the project's own `node_modules` (ADR 0020); walk up to the nearest one if users need it.                                                                                                |
| Console calls with tens of thousands of arguments                  | `console.log(...hugeArray)` can still exceed the 1 MiB line limit; rare, and the M2 app shows the resulting error.                                                                                               |
| Run folders left in `<data>/packages/.runs` after a crash          | Each is a few kilobytes and is removed when its app exits normally. Deleting old ones at start would delete a second running copy's folder; do it once the app runs as a single instance.                        |
| M3 critique leftovers (P3)                                         | Overflow marker on the tab strip, current-section marker in the settings index, Run staying live while Settings shows, and the missing-package prompt on the import line itself. Planned for the M5 design pass. |
| Native menu test                                                   | The menu is built only inside Tauri, which no automated test drives on macOS yet (see the desktop smoke test row); its items come from the tested command registry.                                              |
