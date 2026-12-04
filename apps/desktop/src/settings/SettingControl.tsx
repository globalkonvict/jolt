// SettingControl.tsx: the control for one setting, chosen by its kind.
//
// Why it exists: a registry entry's kind (boolean, number, choice, text) is
// all the settings page needs to draw its row (BUILD_BRIEF section 7, the
// "setting" extension point). Number and text fields keep what you type until
// you leave them or press Enter, then save it if it is valid; an invalid value
// stays on screen with its range after Enter, and goes back on leaving.
// Talks to: the controller's settings; `registry.ts`.

import { useState } from 'react';
import { useController } from '../state/context';
import { useStore } from '../state/store';
import { strings } from '../strings';
import { isValid, SETTINGS, type SettingDef, type SettingId, type Settings } from './registry';
import styles from './SettingsPage.module.css';

/** Props for {@link SettingControl}. */
export interface SettingControlProps {
  /** The setting. */
  id: SettingId;
  /** For text settings: called after a new value is saved (runtime paths rescan). */
  onSaved?(): void;
  /** For choice settings whose options are not fixed (the theme): value and label pairs. */
  options?: readonly (readonly [string, string])[];
}

/** One setting's control, labelled by the row's label (`<id>-label`). */
export function SettingControl({ id, onSaved, options }: SettingControlProps) {
  const controller = useController();
  const value = useStore(controller.settings, (s) => s[id]);
  const def = SETTINGS[id];
  const set = (next: Settings[SettingId]) => {
    controller.setSetting(id, next as never);
    onSaved?.();
  };
  const help = (strings.settings.items[id] as { help?: string }).help;
  const labelled = {
    id,
    'aria-labelledby': `${id}-label`,
    ...(help ? { 'aria-describedby': `${id}-help` } : {}),
  };

  if (def.kind === 'boolean') {
    return (
      <input
        type="checkbox"
        className={styles.checkbox}
        checked={value as boolean}
        onChange={(event) => set(event.target.checked)}
        {...labelled}
      />
    );
  }
  if (def.kind === 'choice' || options) {
    const list =
      options ??
      (def.kind === 'choice'
        ? def.options.map((o) => [o, strings.settings.options[o] ?? o] as const)
        : []);
    return (
      <select
        className={styles.select}
        value={value as string}
        onChange={(event) => set(event.target.value)}
        {...labelled}
      >
        {list.map(([option, label]) => (
          <option key={option} value={option}>
            {label}
          </option>
        ))}
      </select>
    );
  }
  return <Field id={id} value={value as string | number} onSave={set} labelled={labelled} />;
}

/** A number or text field that saves valid values when you leave it or press Enter. */
function Field({
  id,
  value,
  onSave,
  labelled,
}: {
  id: SettingId;
  value: string | number;
  onSave(value: string | number): void;
  labelled: Record<string, string>;
}) {
  const def: SettingDef = SETTINGS[id];
  const [text, setText] = useState(String(value));
  const [seen, setSeen] = useState(value);
  // Follow changes made elsewhere (another field, a reset) while not being edited.
  if (seen !== value) {
    setSeen(value);
    setText(String(value));
  }
  const parsed = def.kind === 'number' ? Number(text) : text;
  const valid = isValid(def, parsed);
  // Enter keeps an invalid value on screen with its message, so it can be fixed;
  // leaving the field puts the saved value back.
  const commit = (leaving: boolean) => {
    if (valid && parsed !== value) onSave(parsed);
    else if (!valid && leaving) setText(String(value));
  };
  return (
    <>
      <input
        className={def.kind === 'number' ? styles.number : styles.text}
        type={def.kind === 'number' ? 'number' : 'text'}
        inputMode={def.kind === 'number' ? 'numeric' : undefined}
        min={def.kind === 'number' ? def.min : undefined}
        max={def.kind === 'number' ? def.max : undefined}
        step={def.kind === 'number' ? (def.step ?? 1) : undefined}
        spellCheck={false}
        value={text}
        aria-invalid={!valid}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => commit(true)}
        onKeyDown={(event) => event.key === 'Enter' && commit(false)}
        {...labelled}
      />
      {!valid && def.kind === 'number' && (
        <span className={styles.invalid} role="alert">
          {strings.settings.range(def.min, def.max)}
        </span>
      )}
    </>
  );
}
