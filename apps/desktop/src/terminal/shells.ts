// shells.ts: the shells the terminal can start, as choices for a select.
//
// Why it exists: the terminal's toolbar and the "Shell" setting offer the same
// list: the login shell first (stored as an empty path), then every detected
// shell. A stored path no longer detected stays listed, so the select never
// shows a different shell from the one chosen.
// Talks to: `ipc.terminalShells`. Used by the terminal panel and the settings page.

import type { Shell } from '@jolt/protocol/ipc';
import { useEffect, useState } from 'react';
import { useController } from '../state/context';
import { strings } from '../strings';

/**
 * The detected shells; null until they are known, and while `enabled` is false.
 * @param enabled whether to ask the backend at all
 */
export function useShells(enabled = true): Shell[] | null {
  const controller = useController();
  const [shells, setShells] = useState<Shell[] | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    controller.ipc.terminalShells().then(
      (found) => live && setShells(found),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [controller, enabled]);
  return shells;
}

/**
 * Value and label pairs for a shell select.
 * @param found the detected shells; null while they are not known yet
 * @param current the chosen path, empty for the login shell
 */
export function shellOptions(found: readonly Shell[] | null, current: string): [string, string][] {
  const shells = found ?? [];
  const own = shells.find((s) => s.default)?.name ?? null;
  const named = (s: Shell) =>
    shells.filter((other) => other.name === s.name).length > 1 ? `${s.name} (${s.path})` : s.name;
  const options: [string, string][] = [
    ['', strings.terminal.loginShell(own)],
    ...shells.map((s): [string, string] => [s.path, named(s)]),
  ];
  if (found && current !== '' && !shells.some((s) => s.path === current)) {
    options.push([current, current]);
  }
  return options;
}
