# Roadmap

Work that is planned but not done, each with a one-line reason (BUILD_BRIEF section 0, rule 3). Code TODOs must link to an entry here.

## Planned by milestone

- **M1 — Engine without UI:** transform, harness, runtime detection, protocol, process supervision, `jolt run`.
- **M2 — App shell:** Tauri app, editor, aligned results, browser-preview mode.
- **M3 to M8:** see `BUILD_BRIEF.md` section 15.

## Deferred items

| Item                                               | Reason                                                                  |
| -------------------------------------------------- | ----------------------------------------------------------------------- |
| External link checking in CI                       | `pnpm verify` stays offline; a networked link check can run in CI only. |
| Release workflow (`.github/workflows/release.yml`) | Needs the Tauri app (M2); written in M8 with the release guide.         |
| `THIRD_PARTY_NOTICES.md` generation                | Written once the shipped dependency set exists (M6 to M8).              |
