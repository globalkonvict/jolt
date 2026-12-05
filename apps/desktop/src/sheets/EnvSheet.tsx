// EnvSheet.tsx: edits environment variables, for one tab or for every tab.
//
// Why it exists: BUILD_BRIEF section 3.2: global and per-tab variables, plus a
// `.env` file. Variables are written as `.env` text, which developers already
// know; lines that are not `NAME=value` are named before saving. A tab can
// also load a `.env` file, read again before each run. Values stay on this
// computer and are never logged (ADR 0021).
// Talks to: the controller (`setTabEnv`, `setGlobalEnv`, `ipc.pickEnvFile`).

import { useState } from 'react';
import { formatDotenv, parseDotenv } from '../env/dotenv';
import { useController } from '../state/context';
import type { Tab } from '../state/controller';
import { useStore } from '../state/store';
import { strings } from '../strings';
import { Sheet } from './Sheet';
import sheet from './Sheet.module.css';

/** Props for {@link EnvSheet}. */
export interface EnvSheetProps {
  /** The tab to edit, or null for the variables every tab gets. */
  tab: Tab | null;
}

/** The environment variables sheet. */
export function EnvSheet({ tab }: EnvSheetProps) {
  const controller = useController();
  const globalEnv = useStore(controller.app, (s) => s.globalEnv);
  const [saved] = useState(() => formatDotenv(tab ? tab.env : globalEnv));
  const [text, setText] = useState(saved);
  const [envFile, setEnvFile] = useState(tab?.envFile ?? null);
  const parsed = parseDotenv(text);
  const bad = parsed.badLines;
  const dirty = text !== saved || envFile !== (tab?.envFile ?? null);

  const save = () => {
    if (bad.length > 0) return;
    if (tab) controller.setTabEnv(tab.id, parsed.vars, envFile);
    else controller.setGlobalEnv(parsed.vars);
    controller.openSheet(null);
  };

  return (
    <Sheet
      title={tab ? strings.envSheet.tabTitle : strings.envSheet.globalTitle}
      subject={tab?.filename}
      dirty={dirty}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <label className={sheet.field}>
          <span className={sheet.label}>{strings.envSheet.variables}</span>
          <textarea
            className={sheet.textarea}
            // biome-ignore lint/a11y/noAutofocus: the sheet opens to be typed into.
            autoFocus
            spellCheck={false}
            placeholder="API_URL=http://localhost:3000"
            value={text}
            aria-invalid={bad.length > 0}
            aria-describedby="env-note"
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              // Enter makes a new line here, so Cmd/Ctrl+Enter saves.
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                event.preventDefault();
                event.stopPropagation();
                save();
              }
            }}
          />
          <span id="env-note" className={bad.length > 0 ? sheet.error : sheet.muted}>
            {bad.length > 0
              ? strings.envSheet.badLines(bad, text.split(/\r?\n/)[bad[0] - 1])
              : strings.envSheet.hint}
          </span>
        </label>
        {tab && (
          <div className={sheet.field}>
            <span className={sheet.label}>{strings.envSheet.file}</span>
            <div className={sheet.inline}>
              <span className={envFile ? sheet.path : sheet.muted}>
                {envFile ?? strings.envSheet.noFile}
              </span>
              <span className={sheet.spacer} />
              <button
                type="button"
                className={sheet.button}
                onClick={async () => {
                  const picked = await controller.ipc.pickEnvFile();
                  if (picked) setEnvFile(picked);
                }}
              >
                {strings.envSheet.chooseFile}
              </button>
              {envFile && (
                <button type="button" className={sheet.button} onClick={() => setEnvFile(null)}>
                  {strings.envSheet.removeFile}
                </button>
              )}
            </div>
            {globalEnv.length > 0 && (
              <span className={sheet.muted}>
                {strings.envSheet.inherits(globalEnv.map(([name]) => name))}
              </span>
            )}
          </div>
        )}
        <div className={sheet.actions}>
          <span className={sheet.muted}>{strings.envSheet.privacy}</span>
          <span className={sheet.spacer} />
          <button type="button" className={sheet.button} onClick={() => controller.openSheet(null)}>
            {strings.sheet.cancel}
          </button>
          <button
            type="submit"
            className={`${sheet.button} ${sheet.primary}`}
            disabled={bad.length > 0}
          >
            {strings.sheet.save}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
