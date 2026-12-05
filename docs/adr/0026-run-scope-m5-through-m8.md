---
status: accepted
date: 2026-12-05
decision-makers: orchestrator
---

# 0026: Read the goal "milestone M5-8" as milestones M5, M6, M7 and M8, in order

## Context and Problem Statement

The `/goal` for this run says "Complete milestone M5-8 of BUILD_BRIEF.md … and do not start later milestones". The brief defines milestones M0 to M8 and no milestone called "M5-8". Nobody is available to ask (BUILD_BRIEF section 0, rule 2). ADR 0002 ("M0-1") and ADR 0017 ("M2-4") met the same question.

## Decision Drivers

- Do not stop short of work the owner asked for, and do not start work they did not.
- Each milestone has its own gate (BUILD_BRIEF section 15).
- Read the same notation the same way every time (ADRs 0002 and 0017).

## Considered Options

- "M5-8" means the range M5 to M8
- "M5-8" means only M5
- "M5-8" means an eighth part of M5

## Decision Outcome

Chosen option: "the range M5 to M8", because ADRs 0002 and 0017 read the notation as a range, the brief has no sub-parts to point at, and M8 is the last milestone, so "later milestones" are none. Each milestone is finished, gated and merged into `main` on its own branch before the next starts, as before.

### Consequences

- Good, because each of M5, M6, M7 and M8 gets a printed gate report, a tick in `PROGRESS.md` and its own merge commit.
- Good, because M8 ends the build: its gate includes the final report of BUILD_BRIEF section 16.
- Bad, because if the owner meant M5 only, the later milestones exist without being asked for. Each sits on its own milestone branch and merge commit, so it is easy to review or drop.

### Confirmation

`PROGRESS.md` shows each milestone gated before the first commit of the next.
