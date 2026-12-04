// MissingPrompt.tsx: says which imported packages are not installed, with Install.
//
// Why it exists: BUILD_BRIEF section 3.2: an import of a missing package is
// detected and offered for install, or installed at once when the user turned
// that on. Shown in the console bar and at the top of the console and packages
// panels, in the warning tone, until the packages are installed.
// Talks to: the controller (`installMissing`, the package state).

import type { EditorView } from '@codemirror/view';
import { Fragment } from 'react';
import { useController } from '../state/context';
import type { Tab } from '../state/controller';
import { useStore } from '../state/store';
import { strings } from '../strings';
import styles from './Packages.module.css';

/** Props for {@link MissingPrompt}. */
export interface MissingPromptProps {
  /** The tab whose latest run imports the packages. */
  tab: Tab;
  /** The editor, which gets the keyboard back once the prompt goes away. */
  view: EditorView | null;
  /** The one-line form for the collapsed console bar. */
  compact?: boolean;
}

/** The missing-package prompt, or nothing when no package is missing. */
export function MissingPrompt({ tab, view, compact }: MissingPromptProps) {
  const controller = useController();
  const missing = useStore(controller.runs, (all) => all[tab.id]?.missing ?? []);
  const busy = useStore(controller.packages.state, (s) => s.busy);
  if (missing.length === 0) return null;
  const install = async () => {
    if (busy !== null) return;
    await controller.installMissing(tab.id);
    // The prompt, and the button that had focus, are gone once the packages are in.
    if (document.activeElement === document.body) view?.focus();
  };
  return (
    <div className={compact ? styles.promptCompact : styles.prompt} role="status">
      <span className={styles.promptText}>
        {busy ?? (
          // Package names are code (the Constant Width Rule); the sentence is not.
          <>
            {missing.map((name, index) => (
              <Fragment key={name}>
                {index > 0 && ', '}
                <code className={styles.code}>{name}</code>
              </Fragment>
            ))}{' '}
            {strings.packages.missingTail(missing.length)}
          </>
        )}
      </span>
      {/* Stays mounted while busy, so keyboard focus is not dropped. */}
      <button
        type="button"
        className={compact ? `${styles.button} ${styles.compactButton}` : styles.button}
        aria-disabled={busy !== null}
        onClick={() => void install()}
      >
        {strings.packages.install}
      </button>
    </div>
  );
}
