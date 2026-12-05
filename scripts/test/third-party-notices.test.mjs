// Tests for scripts/third-party-notices.mjs (which crates ship, and how texts are grouped).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { render, shippedCrates } from '../third-party-notices.mjs';

/** @param {string} name */
const pkg = (name) => ({
  id: name,
  name,
  version: '1.0.0',
  license: 'MIT',
  manifest_path: `/x/${name}/Cargo.toml`,
});
/** @param {string} name @param {string | null} kind */
const dep = (name, kind) => ({ pkg: name, dep_kinds: [{ kind, target: null }] });

test('follows normal dependencies of the roots, not dev or build ones, and leaves out our own crates', () => {
  const metadata = {
    packages: ['app', 'core', 'serde', 'tempfile', 'cc', 'itoa', 'unused'].map(pkg),
    workspace_members: ['app', 'core'],
    resolve: {
      nodes: [
        { id: 'app', deps: [dep('core', null), dep('tempfile', 'dev'), dep('cc', 'build')] },
        { id: 'core', deps: [dep('serde', null)] },
        { id: 'serde', deps: [dep('itoa', null)] },
      ],
    },
  };
  const names = shippedCrates(metadata, ['app'])
    .map((c) => c.name)
    .sort();
  assert.deepEqual(names, ['itoa', 'serde']);
});

test('lists packages without a licence file and prints nothing for them', () => {
  const text = render(
    [],
    [{ name: 'nofile', version: '0.1.0', license: 'MIT', folder: '/no/such/folder' }],
  );
  assert.match(text, /## Packages without a licence file/);
  assert.match(text, /- `nofile` 0\.1\.0: MIT/);
  assert.doesNotMatch(text, /### 1\./);
});
