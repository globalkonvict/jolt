---
status: accepted
date: 2026-12-04
decision-makers: orchestrator
---

# 0004: Frontend state lives in React state plus one tiny in-repo store helper

## Context and Problem Statement

The React frontend (milestone M2) needs shared state: tabs, the current run per tab, settings, detected runtimes, and the console. BUILD_BRIEF section 4.1 leaves state management to us, judged on bundle size, simplicity and newcomer familiarity.

## Decision Drivers

- Smallest correct solution; no dependency for a few lines (BUILD_BRIEF section 2).
- A newcomer with one year of React experience can follow the data flow.
- Results are never stale: late events from an old run are dropped (section 6.1), which must be easy to express.

## Considered Options

- React state and context only
- React state plus a small `createStore` helper over `useSyncExternalStore` (about 30 lines, in repo)
- Zustand
- Redux Toolkit
- Jotai

## Decision Outcome

Chosen option: "React state plus a small `createStore` helper", because React 18+ ships `useSyncExternalStore`, which is exactly the primitive Zustand wraps. A 30-line helper gives the same "store with selectors" model with zero dependencies, and the run-ID check that drops stale events is a plain `if` in the store's update function.

Local UI state (open menus, input text) stays in `useState`. Only state shared across distant components (tabs, runs, settings, runtimes) goes in a store, one store per concern.

### Consequences

- Good, because there is nothing to install or learn beyond React itself.
- Good, because stores are plain modules that tests can drive without rendering.
- Bad, because there are no devtools or middleware. If we find ourselves writing middleware, adopt Zustand instead (same mental model, about 1 KB).

### Confirmation

The helper stays under about 60 lines with a unit test. Revisit if it grows past that or needs persistence or undo middleware.

## Pros and Cons of the Options

### React state and context only

- Good, because it is pure React.
- Bad, because a context value change re-renders every consumer; high-frequency run events would re-render the editor.

### Zustand

- Good, because it is tiny and widely known.
- Bad, because it is a dependency for something the platform already provides.

### Redux Toolkit

- Bad, because it is the largest option and adds concepts (slices, reducers, thunks) a scratchpad does not need.

### Jotai

- Bad, because atom graphs are less familiar to newcomers than a store.
