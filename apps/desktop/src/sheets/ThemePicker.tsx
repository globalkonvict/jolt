// ThemePicker.tsx: the theme list in the palette's frame: Up and Down preview
// each theme, Enter keeps one, Escape goes back to the one before.
//
// Why it exists: trying themes from Settings means choosing each one to see
// it. Here moving through the list is enough, and nothing is saved until
// Enter, which writes `appearance.theme` as the Settings page does. The list
// is the theme list Settings shows (system, built-in, then the user's), so a
// new theme appears here with no change.
// Talks to: the theme list (`Themes`), the controller, `Combobox`, `Sheet`.

import { useEffect } from 'react';
import { useController } from '../state/context';
import { useStore } from '../state/store';
import { strings } from '../strings';
import type { Themes } from '../theme/themes';
import { Combobox } from './Combobox';
import { Sheet } from './Sheet';

/** Props for {@link ThemePicker}. */
export interface ThemePickerProps {
  /** The theme list, and the way to preview one. */
  themes: Themes;
}

/** The theme picker sheet. */
export function ThemePicker({ themes }: ThemePickerProps) {
  const controller = useController();
  const options = useStore(themes.state, (s) => s.options);
  const chosen = useStore(controller.settings, (s) => s['appearance.theme']);
  const rows = options.map((o) => ({
    id: o.id,
    title: o.name,
    detail: o.id === chosen ? strings.palette.current : undefined,
  }));

  // However the sheet closes, the chosen theme shows again: after Enter, that is the new one.
  useEffect(() => () => themes.preview(null), [themes]);

  return (
    <Sheet title={strings.commands['view.theme']} hideTitle>
      <Combobox
        label={strings.palette.themeLabel}
        placeholder={strings.palette.themePlaceholder}
        none={strings.palette.themeNone}
        rows={rows}
        start={Math.max(
          0,
          options.findIndex((o) => o.id === chosen),
        )}
        onActive={themes.preview}
        onPick={(id) => {
          controller.setSetting('appearance.theme', id);
          controller.openSheet(null);
        }}
      />
    </Sheet>
  );
}
