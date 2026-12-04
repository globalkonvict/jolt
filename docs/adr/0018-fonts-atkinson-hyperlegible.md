---
status: accepted
date: 2026-12-04
decision-makers: orchestrator
---

# 0018: Bundle the Atkinson Hyperlegible fonts under the SIL Open Font License

## Context and Problem Statement

`DESIGN.md` sets code and results in Atkinson Hyperlegible Mono and the interface in Atkinson Hyperlegible Next, chosen for legibility (BUILD_BRIEF section 8). The app must work offline and load only bundled content (section 4.4), so the fonts ship inside the app. Both are licensed under the SIL Open Font License 1.1 (OFL-1.1), which is not on the npm licence allowlist (section 9.3 allows "licences compatible with MIT distribution").

## Decision Drivers

- Legibility is the reason these faces were chosen; system fonts differ per platform and break the shared-baseline layout.
- The app loads nothing from the network.
- Only licences that allow shipping inside an MIT app.

## Considered Options

- Bundle the `@fontsource/atkinson-hyperlegible-mono` and `-next` packages (Latin subset, weights in use).
- Use each platform's system monospace and UI fonts.
- Load the fonts from a web font service.

## Decision Outcome

Chosen option: bundle the fontsource packages. OFL-1.1 allows the fonts to be bundled, embedded and redistributed with any software, including commercial and MIT software, as long as the fonts are not sold on their own, keep their copyright notice and licence, and are not renamed if modified. We do not modify them. `OFL-1.1` is added to the allowlist in `scripts/check-npm-licenses.mjs`, which only fonts use.

### Consequences

- Good, because code, results and UI look the same on macOS, Windows and Linux, and the baseline alignment holds.
- Good, because nothing is fetched at run time.
- Bad, because the app carries 56 KB of WOFF2 files plus 70 KB of WOFF fallbacks that fontsource's CSS lists and no supported webview loads (Latin subset only; other scripts fall back to system fonts).
- Obligation: the font licence text goes into `THIRD_PARTY_NOTICES.md` (see `docs/ROADMAP.md`).

### Confirmation

`licences: npm` in `pnpm verify` lists both packages as shipped and passes. The frontend budget row measures JavaScript only; font files are reported by `pnpm build`.
