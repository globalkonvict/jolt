---
status: accepted
date: 2026-12-04
decision-makers: orchestrator
---

# 0012: Write DESIGN.md as an Impeccable seed in M0 and refresh it after the first build

## Context and Problem Statement

BUILD_BRIEF section 8 expects Impeccable's setup command (`/impeccable init`) to write both `PRODUCT.md` and `DESIGN.md` in M0. Impeccable 4.13.2 works differently: `init` writes only `PRODUCT.md`; `DESIGN.md` for a new visual world is written after the first build by its documenter, or before any code by `/impeccable document` in seed mode. Its `world` command, which seeds a full token set, needs an Impeccable account, and logging in to accounts is a human-only step (section 14).

## Decision Drivers

- The M0 checklist requires `DESIGN.md`.
- Use the tool the way its current documentation says (section 0, rule 4); do not fabricate tokens before a build.
- Privacy by default: no telemetry, no accounts (section 2).

## Considered Options

- Seed `DESIGN.md` with `/impeccable document` seed mode, after a direction roll; refresh it in scan mode after the M2 build
- Log in and seed from the Impeccable worlds catalog with `impeccable world <id>`
- Hand-write a full token spec now

## Decision Outcome

Chosen option: "seed mode now, scan-mode refresh after M2", because it is Impeccable's documented path for a project with no code yet, it needs no account, and it commits the world without inventing token values that only a real build can validate (for example measured WCAG contrast).

How it ran:

1. `init` wrote `PRODUCT.md` from the owner's brief (Appendix C), as section 8.2 instructs, instead of a live interview.
2. `concept-seed --scope direction --mode operate` assigned candidate 6 of 7 from a resonance-ordered list (seed reference `seed:9a7b956fd7539b59`). The roll ran degraded, with no catalog challengers, because Impeccable telemetry is turned off (`IMPECCABLE_NO_TELEMETRY=1`) and the roll service is only contacted with telemetry on.
3. No decision page was served, because the brief says not to wait for a human; the assigned direction was taken.
4. The direction contract is in `apps/desktop/.impeccable/surfaces/src-app-tsx.md`; the seed is `DESIGN.md`.

### Consequences

- Good, because the world (technical-report typesetting, plum spot ink, margin change bars, Atkinson Hyperlegible type) is fixed before UI work starts in M2.
- Good, because no colour value is claimed before it is measured.
- Bad, because the roll had no challengers. The owner can re-roll with telemetry on (`impeccable concept-seed --scope direction --mode operate --from seed:9a7b956fd7539b59 --reroll 1`) if they want a fuller hand.

### Confirmation

M2's gate includes running `/impeccable document` in scan mode, which replaces the seed marker with real tokens and writes `.impeccable/design.json`.
