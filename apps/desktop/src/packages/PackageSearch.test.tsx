// PackageSearch.test.tsx: the add field searches the word being typed, after a
// pause, never shows an older word's reply, and works from the keyboard.

import type { PackageHit } from '@jolt/protocol/ipc';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ControllerContext } from '../state/context';
import { createController } from '../state/controller';
import { newTab } from '../state/session';
import { strings } from '../strings';
import { fakeIpc } from '../test/fakeIpc';
import { PackageSearch, searchWord } from './PackageSearch';

const hit = (name: string): PackageHit => ({ name, version: '1.0.0', description: null });

/** The field in a form, as the panel has it. */
function Field({ onSubmit }: { onSubmit(value: string): void }) {
  const [value, setValue] = useState('');
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(value);
      }}
    >
      <label htmlFor="add">add</label>
      <PackageSearch id="add" value={value} onChange={setValue} />
    </form>
  );
}

/** Renders the field, with `search` standing in for the registry. */
function setup(search: (query: string) => Promise<PackageHit[]>) {
  const ipc = fakeIpc();
  const asked: string[] = [];
  ipc.searchPackages = (query) => {
    asked.push(query);
    return search(query);
  };
  const submit = vi.fn();
  const controller = createController(ipc, { tabs: [newTab('t1', 'a.ts', '')], activeId: 't1' });
  render(
    <ControllerContext.Provider value={controller}>
      <Field onSubmit={submit} />
    </ControllerContext.Provider>,
  );
  return { asked, submit, user: userEvent.setup(), field: screen.getByRole('combobox') };
}

describe('package search', () => {
  it('searches the last name without its version', () => {
    expect(searchWord('zod@3, lodash')).toBe('lodash');
    expect(searchWord('zod lodash@4')).toBe('lodash');
    expect(searchWord('@types/node@22')).toBe('@types/node');
    expect(searchWord('zod ')).toBe('');
  });

  it('asks once after a pause, and choosing replaces the word being typed', async () => {
    const { asked, user, field } = setup(async () => [hit('lodash'), hit('lodash-es')]);
    await user.type(field, 'zod loda');
    expect(await screen.findByRole('option', { name: /lodash-es/ })).toBeTruthy();
    expect(asked).toEqual(['loda']);
    expect(field.getAttribute('aria-expanded')).toBe('true');
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(field.getAttribute('aria-activedescendant')).toBe('packages-suggestions-1');
    await user.keyboard('{Enter}');
    expect((field as HTMLInputElement).value).toBe('zod lodash-es');
    expect(field.getAttribute('aria-expanded')).toBe('false');
    // The chosen name is not searched for again.
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(asked).toEqual(['loda']);
  });

  it('drops a reply for an older word', async () => {
    const replies = new Map<string, (hits: PackageHit[]) => void>();
    const { user, field } = setup((query) => new Promise((resolve) => replies.set(query, resolve)));
    await user.type(field, 'lo');
    await waitFor(() => expect(replies.has('lo')).toBe(true));
    await user.type(field, 'da');
    await waitFor(() => expect(replies.has('loda')).toBe(true));
    replies.get('loda')?.([hit('lodash')]);
    expect(await screen.findByRole('option', { name: /lodash/ })).toBeTruthy();
    replies.get('lo')?.([hit('lowdb')]);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole('option', { name: /lowdb/ })).toBeNull();
  });

  it('Escape closes the list; Enter with nothing picked still installs', async () => {
    const { submit, user, field } = setup(async () => [hit('zod')]);
    await user.type(field, 'zo');
    await screen.findByRole('option', { name: /zod/ });
    await user.keyboard('{Escape}');
    expect(field.getAttribute('aria-expanded')).toBe('false');
    await user.keyboard('{Enter}');
    expect(submit).toHaveBeenCalledWith('zo');
  });

  it('says when nothing matched or the search failed, and skips one letter', async () => {
    const { asked, user, field } = setup(async (query) => {
      if (query === 'qq') throw new Error('Could not search the npm registry.');
      return [];
    });
    await user.type(field, 'z');
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(asked).toEqual([]);
    await user.type(field, 'z');
    expect(await screen.findByText(strings.packages.noneFound)).toBeTruthy();
    await user.clear(field);
    await user.type(field, 'qq');
    expect(await screen.findByText('Could not search the npm registry.')).toBeTruthy();
  });
});
