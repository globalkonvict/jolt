// PackagesPanel.tsx: the app's packages: add, update, remove.
//
// Why it exists: BUILD_BRIEF section 3.2: a packages panel lists, adds,
// updates and removes packages. They live in the app's own folder, installed
// with the package manager of the tab's runtime, never globally, and install
// scripts stay off unless the user turns them on (ADR 0020). The footnote says
// so where it matters.
// Talks to: the controller's package actions, `ipc.appPaths`.

import type { EditorView } from '@codemirror/view';
import { useEffect, useState } from 'react';
import { useController } from '../state/context';
import type { Tab } from '../state/controller';
import { useStore } from '../state/store';
import { strings } from '../strings';
import { MissingPrompt } from './MissingPrompt';
import styles from './Packages.module.css';

/** Props for {@link PackagesPanel}. */
export interface PackagesPanelProps {
  /** The active tab; its runtime picks the package manager. */
  tab: Tab;
  /** The editor, for the missing-package prompt. */
  view: EditorView | null;
}

/** The add field's id; "Show packages" puts the cursor there. */
export const PACKAGES_INPUT_ID = 'packages-add';

/** The packages panel. */
export function PackagesPanel({ tab, view }: PackagesPanelProps) {
  const controller = useController();
  const { list, busy, error } = useStore(controller.packages.state, (s) => s);
  const scripts = useStore(controller.settings, (s) => s['packages.runScripts']);
  const [names, setNames] = useState('');
  const [folder, setFolder] = useState<string | null>(null);
  const runtime = tab.runtimeId ?? '';
  const change = controller.packages.change;

  useEffect(() => {
    void controller.packages.refresh();
    void controller.ipc.appPaths().then(
      (p) => setFolder(`${p.data}/packages`),
      () => {},
    );
  }, [controller]);

  const install = async () => {
    const wanted = names.split(/[\s,]+/).filter(Boolean);
    if (await change('install', wanted, runtime, () => controller.run(tab.id))) setNames('');
  };

  // The row goes away with its button; the keyboard moves to the next row's Remove,
  // else the previous one's, else the add field (WCAG 2.4.3).
  const remove = async (name: string, index: number) => {
    const next = list?.[index + 1]?.name ?? list?.[index - 1]?.name;
    // If the removal failed, the row is still there, so its own button takes focus back.
    const goal = (await change('remove', [name], runtime)) ? next : name;
    requestAnimationFrame(() => {
      // An install can take seconds: if the person has moved on, leave focus where they put it,
      // or a later Enter would press the next Remove.
      const here = document.activeElement;
      if (here && here !== document.body && !here.matches('[data-remove]')) return;
      const button =
        goal && document.querySelector<HTMLElement>(`[data-remove="${CSS.escape(goal)}"]`);
      (button || document.getElementById(PACKAGES_INPUT_ID))?.focus();
    });
  };

  return (
    <div className={styles.panel}>
      <MissingPrompt tab={tab} view={view} />
      <form
        className={styles.add}
        onSubmit={(event) => {
          event.preventDefault();
          void install();
        }}
      >
        <label htmlFor={PACKAGES_INPUT_ID} className={styles.addLabel}>
          {strings.packages.addLabel}
        </label>
        <input
          id={PACKAGES_INPUT_ID}
          className={styles.input}
          placeholder={strings.packages.addPlaceholder}
          spellCheck={false}
          autoCapitalize="off"
          value={names}
          onChange={(event) => setNames(event.target.value)}
        />
        <button
          type="submit"
          className={styles.button}
          disabled={busy !== null || names.trim() === ''}
        >
          {strings.packages.install}
        </button>
        {/* Beside the field, not above the list, so the rows never jump during a change. */}
        <span className={styles.busy} role="status">
          {busy}
        </span>
      </form>
      {error && (
        <pre className={styles.error} role="alert">
          {error}
        </pre>
      )}
      {list !== null && list.length === 0 ? (
        <p className={styles.empty}>{strings.packages.empty}</p>
      ) : (
        <table className={styles.table}>
          <caption className="visually-hidden">{strings.packages.tab}</caption>
          <thead>
            <tr className={styles.headRow}>
              <th scope="col">{strings.packages.name}</th>
              <th scope="col">{strings.packages.wanted}</th>
              <th scope="col">{strings.packages.version}</th>
              <th scope="col">
                <span className="visually-hidden">{strings.packages.actions}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {list?.map((p, index) => (
              <tr key={p.name} className={styles.row}>
                <th scope="row" className={styles.name}>
                  {p.name}
                </th>
                <td className={styles.wanted}>{p.wanted}</td>
                <td className={styles.version}>{p.version ?? strings.packages.notInstalled}</td>
                <td className={styles.actions}>
                  <button
                    type="button"
                    className={styles.textButton}
                    disabled={busy !== null}
                    aria-label={strings.packages.updateOne(p.name)}
                    onClick={() => void change('update', [p.name], runtime)}
                  >
                    {strings.packages.update}
                  </button>
                  <button
                    type="button"
                    className={styles.textButton}
                    disabled={busy !== null}
                    aria-label={strings.packages.removeOne(p.name)}
                    data-remove={p.name}
                    onClick={() => void remove(p.name, index)}
                  >
                    {strings.packages.remove}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className={styles.footnote}>
        {strings.packages.footnote(
          strings.packages.managers[tab.runtimeId ?? 'node'] ?? strings.packages.managers.node,
          scripts,
        )}{' '}
        {folder && <span className={styles.path}>{folder}</span>}
      </p>
    </div>
  );
}
