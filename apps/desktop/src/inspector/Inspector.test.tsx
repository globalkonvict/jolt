// Inspector.test.tsx: value history keeps its place per line.

import { act, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { strings } from '../strings';
import { finished, num, value } from '../test/build';
import { renderWindow } from '../test/renderWindow';

describe('value history', () => {
  it('opens another line on its newest value, not the iteration picked on the last line', async () => {
    const { ipc, user } = await renderWindow(undefined, 'a\nb\n');
    const run = ipc.runs.at(-1);
    if (!run) throw new Error('no run');
    await act(async () => {
      run.emit(
        ...[0, 1, 2].map((i) => value(run.runId, 1, num(i), i)),
        ...[0, 1, 2].map((i) => value(run.runId, 2, num(10 + i), i)),
        finished(run.runId),
      );
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    const scrubber = () => screen.getByRole('slider', { name: strings.inspector.scrub });
    await user.click(screen.getByRole('button', { name: /^Line 1:/ }));
    await user.click(screen.getByRole('button', { name: strings.inspector.previous }));
    await user.click(screen.getByRole('button', { name: strings.inspector.previous }));
    expect(scrubber().getAttribute('aria-valuetext')).toBe(strings.inspector.iteration(1, 3));
    await user.click(screen.getByRole('button', { name: /^Line 2:/ }));
    expect(scrubber().getAttribute('aria-valuetext')).toBe(strings.inspector.iteration(3, 3));
  });
});
