// SettingsPage.tsx: every setting, drawn from the registry, in place of the code.
//
// Why it exists: BUILD_BRIEF section 3.2 lists the settings; section 7 says one
// registry entry gives the settings row. The page is set like a manual's
// OPTIONS section (M3 shape brief): a section index on the left, and rows of
// label, key, help and control on the right. Changes apply at once and are
// saved to settings.json, whose path closes the page. A few rows act rather
// than store (reload themes, remove a Node.js Jolt installed, edit global
// variables); they sit in the section they belong to.
// Talks to: the controller, `registry.ts`, the theme list.

import { ArrowLeft } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { matchesQuery } from '../sheets/filter';
import { useController } from '../state/context';
import { useStore } from '../state/store';
import { strings } from '../strings';
import type { Themes } from '../theme/themes';
import { SECTIONS, SETTING_IDS, SETTINGS, type SectionId, type SettingId } from './registry';
import { SettingControl } from './SettingControl';
import styles from './SettingsPage.module.css';

/** Props for {@link SettingsPage}. */
export interface SettingsPageProps {
  /** The theme list, for the theme setting. */
  themes: Themes;
}

/** The settings page. */
export function SettingsPage({ themes }: SettingsPageProps) {
  const controller = useController();
  const [query, setQuery] = useState('');
  const [paths, setPaths] = useState<{ data: string; themes: string } | null>(null);

  useEffect(() => {
    void controller.ipc.appPaths().then(setPaths, () => setPaths(null));
    const onKey = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        controller.app.get().sheet === null
      ) {
        controller.showScreen('workspace');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [controller]);

  const found = (id: SettingId) => {
    const item: { label: string; help?: string } = strings.settings.items[id];
    return matchesQuery(`${item.label} ${item.help ?? ''} ${id}`, query);
  };
  const sections = SECTIONS.map((section) => ({
    section,
    ids: SETTING_IDS.filter((id) => SETTINGS[id].section === section && found(id)),
  })).filter((s) => s.ids.length > 0);

  return (
    <main className={styles.page} aria-labelledby="settings-title">
      <nav className={styles.index} aria-label={strings.settings.index}>
        <button
          type="button"
          className={styles.back}
          onClick={() => controller.showScreen('workspace')}
        >
          <ArrowLeft size={14} aria-hidden="true" />
          {strings.settings.back}
        </button>
        <input
          className={styles.search}
          type="search"
          aria-label={strings.settings.search}
          placeholder={strings.settings.search}
          spellCheck={false}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <ul className={styles.contents}>
          {sections.map(({ section }) => (
            <li key={section}>
              <a className={styles.contentsLink} href={`#settings-${section}`}>
                {strings.settings.sections[section]}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className={styles.body}>
        <div className={styles.column}>
          <h2 id="settings-title" className={styles.title}>
            {strings.settings.title}
          </h2>
          {sections.length === 0 && (
            <p className={styles.none}>{strings.settings.noMatch(query)}</p>
          )}
          {sections.map(({ section, ids }) => (
            <section
              key={section}
              id={`settings-${section}`}
              aria-labelledby={`settings-${section}-head`}
            >
              <h3 id={`settings-${section}-head`} className={styles.head}>
                {strings.settings.sections[section]}
              </h3>
              {ids.map((id) => (
                <SettingRow key={id} id={id} themes={themes} />
              ))}
              {query === '' && (
                <SectionExtras
                  section={section}
                  themes={themes}
                  themesFolder={paths?.themes ?? null}
                />
              )}
            </section>
          ))}
          {paths && (
            <p className={styles.closing}>
              {strings.settings.savedIn}{' '}
              <span className={styles.path}>{`${paths.data}/settings.json`}</span>
            </p>
          )}
        </div>
      </div>
    </main>
  );
}

/** A row: label, key and help on the left, the control on the right. */
function Row({
  labelId,
  label,
  settingKey,
  help,
  children,
}: {
  labelId: string;
  label: string;
  settingKey?: string;
  help?: string;
  children: ReactNode;
}) {
  return (
    <div className={styles.row}>
      <div className={styles.text}>
        <span id={labelId} className={styles.label}>
          {label}
        </span>
        {settingKey && <code className={styles.key}>{settingKey}</code>}
        {help && (
          <p id={`${settingKey ?? labelId}-help`} className={styles.help}>
            {help}
          </p>
        )}
      </div>
      <div className={styles.control}>{children}</div>
    </div>
  );
}

function SettingRow({ id, themes }: { id: SettingId; themes: Themes }) {
  const controller = useController();
  const themeOptions = useStore(themes.state, (s) => s.options);
  const item: { label: string; help?: string } = strings.settings.items[id];
  const rescan =
    id.startsWith('runtimes.') && id.endsWith('Path') ? () => void controller.init() : undefined;
  return (
    <Row labelId={`${id}-label`} label={item.label} settingKey={id} help={item.help}>
      <SettingControl
        id={id}
        onSaved={rescan}
        options={
          id === 'appearance.theme' ? themeOptions.map((o) => [o.id, o.name] as const) : undefined
        }
      />
      {id === 'advanced.snippetsFolder' && (
        <button
          type="button"
          className={styles.button}
          onClick={async () => {
            const folder = await controller.ipc.pickFolder();
            if (folder) controller.setSetting('advanced.snippetsFolder', folder);
          }}
        >
          {strings.settings.choose}
        </button>
      )}
    </Row>
  );
}

/** Rows that act instead of storing a value, at the end of their section. */
function SectionExtras({
  section,
  themes,
  themesFolder,
}: {
  section: SectionId;
  themes: Themes;
  themesFolder: string | null;
}) {
  const controller = useController();
  const problems = useStore(themes.state, (s) => s.problems);
  const runtimes = useStore(controller.app, (s) => s.runtimes);
  const [removing, setRemoving] = useState<string | null>(null);

  if (section === 'appearance') {
    return (
      <Row
        labelId="themes-folder"
        label={strings.settings.themesFolder}
        help={themesFolder ?? undefined}
      >
        <button type="button" className={styles.button} onClick={() => void themes.reload()}>
          {strings.settings.reloadThemes}
        </button>
        {problems.length > 0 && (
          <ul className={styles.problems}>
            {problems.map((p) => (
              <li key={p.file}>{strings.settings.themeProblem(p.file, p.message)}</li>
            ))}
          </ul>
        )}
      </Row>
    );
  }
  if (section === 'run') {
    return (
      <Row
        labelId="global-env"
        label={strings.commands['env.global']}
        help={strings.settings.globalEnvHelp}
      >
        <button
          type="button"
          className={styles.button}
          onClick={() => controller.openSheet('globalEnv')}
        >
          {strings.settings.edit}
        </button>
      </Row>
    );
  }
  if (section !== 'runtimes') return null;
  return (
    <Row labelId="detected" label={strings.settings.detected} help={strings.settings.detectedHelp}>
      <button
        type="button"
        className={styles.button}
        disabled={runtimes === null}
        onClick={() => void controller.init()}
      >
        {runtimes === null ? strings.strip.scanning : strings.settings.scanAgain}
      </button>
      <ul className={styles.runtimes} aria-labelledby="detected">
        {runtimes?.map((r) => (
          <li key={`${r.id}:${r.path}`} className={styles.runtime}>
            <span className={styles.runtimeName}>
              {r.name} {r.version.major}.{r.version.minor}.{r.version.patch}
            </span>
            <span className={styles.foundBy}>{strings.settings.foundBy(r.foundBy)}</span>
            <code className={styles.runtimePath} title={r.path}>
              {r.path}
            </code>
            {r.foundBy === 'managed' && (
              <button
                type="button"
                className={styles.button}
                disabled={removing !== null}
                onClick={async () => {
                  setRemoving(r.path);
                  try {
                    await controller.ipc.removeManaged(r.path);
                    await controller.init();
                  } catch (error) {
                    controller.app.update((s) => ({ ...s, notice: String(error) }));
                  } finally {
                    setRemoving(null);
                  }
                }}
              >
                {removing === r.path ? strings.settings.removing : strings.settings.remove}
              </button>
            )}
          </li>
        ))}
      </ul>
    </Row>
  );
}
