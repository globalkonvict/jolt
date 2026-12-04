// Shortcuts.tsx: the keyboard shortcuts reference, from the command registry.
//
// Why it exists: BUILD_BRIEF section 3.1 asks for a shortcuts reference. It is
// generated from the same rows as docs/reference/shortcuts.md, so the two and
// the real keys never disagree.
// Talks to: `commands/reference.ts`, `Sheet`.

import { label } from '../commands/keys';
import { shortcutRows } from '../commands/reference';
import { strings } from '../strings';
import { Sheet } from './Sheet';
import sheet from './Sheet.module.css';
import styles from './Shortcuts.module.css';

/** The shortcuts reference sheet. */
export function Shortcuts() {
  return (
    <Sheet title={strings.commands['help.shortcuts']}>
      <div className={styles.body}>
        {shortcutRows().map(({ menu, rows }) => (
          <table key={menu} className={styles.table}>
            <caption className={styles.caption}>{strings.menus[menu]}</caption>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <th scope="row" className={styles.command}>
                    {row.title}
                  </th>
                  <td className={sheet.keys}>{row.keys.map((k) => label(k)).join('  ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </div>
      <p className={sheet.footnote}>{strings.palette.shortcutsNote}</p>
    </Sheet>
  );
}
