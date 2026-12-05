# How to add an output viewer

An output viewer is one way the inspector can show a value. The inspector lists every viewer whose `applies` function accepts the value, as tabs, and starts on the first one. This guide adds a `duration` viewer that shows a number of milliseconds as seconds. Use your own id and rules for a real viewer. Read the header of `apps/desktop/src/viewers/registry.ts` and ADR 0024 (`docs/adr/0024-m4-compare-viewers-permissions.md`) for the background.

A viewer sees only the value (a `Preview` from `@jolt/protocol`), never the variable name. So `applies` must decide from the value alone: here, any finite number of 1000 or more. A number arrives as text (`"1500"`, `"NaN"`, `"-0"`), so it goes through `Number(...)` first.

## 1. Add the title

In `apps/desktop/src/strings.ts`, add the id to `strings.viewers.titles`. If the viewer shows words (here, the unit `s`), add a string for them next to it: UI text lives only in this file. A viewer that shows only a number or code needs no extra string.

```ts
titles: { table: 'Table', json: 'JSON', response: 'Response', tree: 'Tree', duration: 'Duration' },
```

```ts
/** The duration viewer's text: a number of seconds, already formatted. */
seconds: (n: string) => `${n} s`,
```

Do this first. `ViewerId` is derived from `titles`, so step 3 does not compile without it.

## 2. Write the component

Create `apps/desktop/src/viewers/Duration.tsx`. It exports the `applies` test and the component, like `Table.tsx` (`isTable`, `Table`) and `JsonViewer.tsx` (`isJson`, `JsonViewer`). Start the file with a header comment and give each export a TSDoc comment.

```tsx
// Duration.tsx: a number of milliseconds shown as seconds.
//
// Why it exists: the example viewer of docs/how-to/add-an-output-viewer.md.
// Talks to: nothing; it draws plain text.

import type { Preview } from '@jolt/protocol';
import { strings } from '../strings';
import type { ViewerProps } from './registry';

/**
 * Whether the duration viewer can show `value`: a finite number of 1000 or more.
 * @param value the value
 */
export function isDuration(value: Preview): boolean {
  return (
    value.kind === 'number' && Number.isFinite(Number(value.value)) && Number(value.value) >= 1000
  );
}

/** The number of milliseconds, in seconds. */
export function Duration({ value }: ViewerProps) {
  const ms = value.kind === 'number' ? Number(value.value) : 0;
  return <p>{strings.viewers.seconds(String(ms / 1000))}</p>;
}
```

## 3. Register it

In `apps/desktop/src/viewers/registry.ts`, import it and add one entry to `VIEWERS`. Put it before the `tree` entry, which applies to everything and must stay last. Order matters: the first viewer that applies is the one shown first, so this makes `Duration` the starting tab for large numbers.

```ts
import { Duration, isDuration } from './Duration';
```

```ts
{ id: 'duration', applies: isDuration, Component: Duration },
```

## 4. Test it

In `apps/desktop/src/viewers/viewers.test.tsx`, add inside the `applies` block, and one more test after it:

```tsx
it('duration: finite numbers of 1000 or more only', () => {
  expect(ids(num(1500))).toEqual(['duration', 'tree']);
  expect(ids(num(999))).toEqual(['tree']);
  expect(ids(str('1500'))).toEqual(['tree']);
});
```

```tsx
describe('duration', () => {
  it('shows milliseconds as seconds', () => {
    show(num(1500), 'duration');
    expect(screen.getByText('1.5 s')).toBeTruthy();
  });
});
```

Run it:

```sh
pnpm --filter ./apps/desktop exec vitest run src/viewers
```

It ends with a line such as `Tests  N passed (N)`. A failure names the test and the expected and received lists of viewer ids.

If your viewer applies to values that other tests already use, their expected lists change. For example, a viewer for every whole number makes the json test's `expect(ids(num(1))).toEqual(['tree'])` fail. The new list (`['hex', 'tree']`) is the right answer: update the expectation.

The tabpanel around a viewer already carries its name. Use the `label` prop only on an element that takes a name, such as a table or a tree (see `Table.tsx`); on a plain `<p>`, the lint check rejects `aria-label`.

## 5. Check everything

```sh
pnpm format
pnpm verify
```

`pnpm format` also runs `cargo fmt`, so Rust must be on your `PATH` (if `cargo` is not found, run `. "$HOME/.cargo/env"` first).

`pnpm verify` prints a table and ends with `VERIFY: PASS`. On `VERIFY: FAIL`, open the log named in the failing row, `target/verify/<check>.log`. Typical failures: a TypeScript error (a missing `titles` entry, or a missing TSDoc comment), a formatting diff (run `pnpm format` again), or another test that shows a number of 1000 or more and now finds an extra `Duration` tab.
