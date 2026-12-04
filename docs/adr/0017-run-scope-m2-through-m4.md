---
status: accepted
date: 2026-12-04
decision-makers: orchestrator
---

# 0017: Read the goal "milestone M2-4" as milestones M2, M3 and M4, in order

## Context and Problem Statement

The `/goal` for this run says "Complete milestone M2-4 of BUILD_BRIEF.md … and do not start later milestones". The brief defines milestones M0 to M8 and no milestone called "M2-4". Nobody is available to ask (BUILD_BRIEF section 0, rule 2). ADR 0002 met the same question for "M0-1".

## Decision Drivers

- Do not start work the owner did not ask for.
- Do not stop short of work the owner did ask for.
- Each milestone has its own gate (BUILD_BRIEF section 15).
- Read the same notation the same way every time (ADR 0002).

## Considered Options

- "M2-4" means the range M2 to M4
- "M2-4" means only M2
- "M2-4" means a fourth part of M2

## Decision Outcome

Chosen option: "the range M2 to M4", because ADR 0002 already read "M0-1" as a range, the brief has no sub-parts to point at, and gating each milestone before the next starts also satisfies the stricter readings: M2 is finished, gated and merged before any M3 work starts.

### Consequences

- Good, because each of M2, M3 and M4 gets a printed gate report and a tick in `PROGRESS.md`.
- Bad, because if the owner meant M2 only, M3 and M4 exist without being asked for. Each sits on its own milestone branch and merge commit, so it is easy to review or drop.
- M5 and later are not started.

### Confirmation

`PROGRESS.md` shows each milestone gated before the first commit of the next, and nothing from M5 or later is present.
