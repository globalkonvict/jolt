// MissingPrompt.tsx: says which imported packages are not installed, with Install.
//
// Why it exists: BUILD_BRIEF section 3.2: an import of a missing package is
// detected and offered for install, or installed at once when the user turned
// that on. Shown in the console bar and at the top of the console and packages
// panels, in the warning tone, until the packages are installed.
// Talks to: the controller (`installMissing`, the package state).

import { useController } from '../state/context';
import type { Tab } from '../state/controller';
import { useStore } from '../state/store';
import { strings } from '../strings';
import styles from './Packages.module.css';

/** Props for {@link MissingPrompt}. */
export interface MissingPromptProps {
  /** The tab whose latest run imports the packages. */
  tab: Tab;
  /** The one-line form for the collapsed console bar. */
  compact?: boolean;
}

/** The missing-package prompt, or nothing when no package is missing. */
export function MissingPrompt({ tab, compact }: MissingPromptProps) {
  const controller = useController();
  const missing = useStore(controller.runs, (all) => all[tab.id]?.missing ?? []);
  const busy = useStore(controller.packages.state, (s) => s.busy);
  if (missing.length === 0) return null;
  return (
    <div className={compact ? styles.promptCompact : styles.prompt} role="status">
      <span className={styles.promptText}>{busy ?? strings.packages.missing(missing)}</span>
      {busy === null && (
        <button
          type="button"
          className={styles.button}
          onClick={() => void controller.installMissing(tab.id)}
        >
          {strings.packages.install}
        </button>
      )}
    </div>
  );
}
