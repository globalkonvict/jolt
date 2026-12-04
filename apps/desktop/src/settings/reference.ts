// reference.ts: writes docs/reference/settings.md from the settings registry.
//
// Why it exists: BUILD_BRIEF section 3.2 asks for settings stored as a
// human-readable file with a documented schema. The schema is the registry,
// so the documentation is generated from it, and a test keeps the two in step.
// Talks to: `registry.ts`, `strings.ts`.

import { markdownTable } from '../markdownTable';
import { strings } from '../strings';
import { SECTIONS, SETTING_IDS, SETTINGS, type SettingDef } from './registry';

function kindOf(def: SettingDef): string {
  switch (def.kind) {
    case 'boolean':
      return '`true` or `false`';
    case 'number':
      return `whole number, ${def.min} to ${def.max}`;
    case 'choice':
      return def.options.map((o) => `\`"${o}"\``).join(', ');
    case 'text':
      return 'text';
  }
}

/** The text of docs/reference/settings.md. */
export function settingsMarkdown(): string {
  const lines = [
    '# Settings',
    '',
    '<!-- Generated from apps/desktop/src/settings/registry.ts by `pnpm reference` in apps/desktop. Do not edit by hand. -->',
    '',
    'Settings are kept in `settings.json` in the app data folder (the settings page shows its path). The file holds only values that differ from the default, so it stays short and can be edited by hand. A value that is not valid is replaced by its default and named in the status line; keys the app does not know are kept as they are (ADR 0021).',
    '',
    '```json',
    '{',
    '  "editor.fontSize": 16,',
    '  "run.mode": "manual"',
    '}',
    '```',
  ];
  for (const section of SECTIONS) {
    const ids = SETTING_IDS.filter((id) => SETTINGS[id].section === section);
    const rows = ids.map((id) => {
      const def: SettingDef = SETTINGS[id];
      const item: { label: string; help?: string } = strings.settings.items[id];
      const value = JSON.stringify(def.default);
      const text = [item.label, item.help].filter(Boolean).join('. ').replace(/\.\./g, '.');
      return [`\`${id}\``, kindOf(def), `\`${value}\``, text];
    });
    lines.push('', `## ${strings.settings.sections[section]}`, '');
    lines.push(...markdownTable(['Key', 'Value', 'Default', 'What it does'], rows));
    // The page shows this over the Deno switches; it applies to every one of them.
    if (section === 'runtimes') {
      const deno = strings.settings.denoPermissions;
      lines.push('', `${deno.title}: ${deno.help}`);
    }
  }
  return `${lines.join('\n')}\n`;
}
