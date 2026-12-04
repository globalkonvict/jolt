---
status: accepted
date: 2026-12-04
decision-makers: orchestrator
---

# 0001: Record architecture decisions as MADR files

## Context and Problem Statement

The build runs with nobody watching (BUILD_BRIEF section 0), so every undecided question is settled by the orchestrator. Those decisions must be visible to the owner and to future contributors, who were not present when they were made.

## Decision Drivers

- A stranger must be able to learn why the code is the way it is (BUILD_BRIEF section 11).
- Low ceremony: decisions are written while working, not afterwards.

## Considered Options

- MADR files in `docs/adr/`
- A single `DECISIONS.md` log
- Decisions only in commit messages

## Decision Outcome

Chosen option: "MADR files in `docs/adr/`", because one file per decision is easy to link from code comments and docs, and MADR is a widely used, lightweight format that the brief asks for by name.

### Consequences

- Good, because each decision has a stable link such as `docs/adr/0003-transform-library-oxc.md`.
- Good, because superseding a decision leaves the old reasoning in place.
- Bad, because the number of files grows; `docs/adr/README.md` lists them all.

### Confirmation

Every decision the brief delegates has an ADR before the code that depends on it merges. The index in `docs/adr/README.md` is checked by the link checker in `pnpm verify`.

## More Information

Template: [0000-template.md](0000-template.md). An ADR is never edited to reverse its decision; write a new one and mark the old one `superseded by ADR-NNNN`.
