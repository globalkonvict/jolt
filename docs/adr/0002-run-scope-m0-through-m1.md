---
status: accepted
date: 2026-12-04
decision-makers: orchestrator
---

# 0002: Read the goal "milestone M0-1" as milestones M0 and M1, in order

## Context and Problem Statement

The `/goal` for this run says "Complete milestone M0-1 of BUILD_BRIEF.md … and do not start later milestones". The brief defines milestones M0 to M8 and no milestone or sub-milestone called "M0-1". Nobody is available to ask (BUILD_BRIEF section 0, rule 2).

## Decision Drivers

- Do not start work the owner did not ask for.
- Do not stop short of work the owner did ask for.
- Each milestone has its own gate (BUILD_BRIEF section 15).

## Considered Options

- "M0-1" means the range M0 to M1
- "M0-1" means only M0 (the "-1" being a typo)
- "M0-1" means a first part of M0

## Decision Outcome

Chosen option: "the range M0 to M1", because "N-M" is the usual way to write a range, the brief has no sub-parts to point at, and doing M0 first with its own gate report before M1 satisfies the stricter reading as well: M0 is finished and gated before any M1 work starts.

### Consequences

- Good, because both milestones get a printed gate report and a tick in `PROGRESS.md`.
- Bad, because if the owner meant M0 only, M1 work exists that they did not ask for yet. It is isolated on its own commits after the M0 gate, so it is easy to review or drop.
- M2 and later are not started.

### Confirmation

`PROGRESS.md` shows M0 gated before the first M1 commit, and nothing from M2 or later is present.
