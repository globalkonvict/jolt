// SettingsPage.tsx: every setting, drawn from the registry, in the Settings tab.
//
// Why it exists: BUILD_BRIEF section 3.2 lists the settings; section 7 says one
// registry entry gives the settings row. The page is set like a manual's
// OPTIONS section (M3 shape brief): a section index on the left, and rows of
// label, key, help and control on the right. Changes apply at once and are
// saved to settings.json, whose path closes the page. A few rows act rather
// than store (reload themes, remove a Node.js Jolt installed, edit global
// variables); they sit in the section they belong to. Back and Escape go to
// the code like switching tabs; the tab's own × closes it.
// Talks to: the controller, `registry.ts`, the theme list.

import { ArrowLeft } from 'lucide-react';
import { Fragment, type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';
import { matchesQuery } from '../sheets/filter';
import { useController } from '../state/context';
import { useStore } from '../state/store';
import { plainTitle, strings } from '../strings';
import { shellOptions, useShells } from '../terminal/shells';
import type { Themes } from '../theme/themes';
import {
  DENO_PERMISSIONS,
  SECTIONS,
  SETTING_IDS,
  SETTINGS,
  type SectionId,
  type SettingId,
} from './registry';
import { SettingControl } from './SettingControl';
import styles from './SettingsPage.module.css';

/** The id of the settings search, which takes the keyboard each time Settings is opened. */
export const SETTINGS_SEARCH_ID = 'settings-search';

/** Props for {@link SettingsPage}. */
export interface SettingsPageProps {
  /** The theme list, for the theme setting. */
  themes: Themes;
}

/** The settings page. */
export function SettingsPage({ themes }: SettingsPageProps) {
  const controller = useController();
  const [query, setQuery] = useState(() => controller.app.get().settingsQuery);
  const [paths, setPaths] = useState<{ data: string; themes: string } | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // The code is hidden now, so the keyboard starts in search instead of nowhere,
    // unless it is moving along the tab strip (the tabs pattern keeps it there).
    if (!document.activeElement?.closest('[role="tablist"]')) search.current?.focus();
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
    const item: { label: string; help?: string; keywords?: string } = strings.settings.items[id];
    return matchesQuery(`${item.label} ${item.help ?? ''} ${item.keywords ?? ''} ${id}`, query);
  };
  const sections = SECTIONS.map((section) => ({
    section,
    ids: SETTING_IDS.filter((id) => SETTINGS[id].section === section && found(id)),
    extras: section in EXTRA_TEXT && matchesQuery(EXTRA_TEXT[section] ?? '', query),
  })).filter((s) => s.ids.length > 0 || s.extras);
  const current = useSectionInView(body, sections.map((s) => s.section).join());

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
          ref={search}
          id={SETTINGS_SEARCH_ID}
          className={styles.search}
          type="search"
          aria-label={strings.settings.search}
          placeholder={strings.settings.search}
          spellCheck={false}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            // The first Escape clears the search; the next one leaves the page.
            if (event.key === 'Escape' && query !== '') {
              event.preventDefault();
              setQuery('');
            }
          }}
        />
        <ul className={styles.contents}>
          {sections.map(({ section }) => (
            <li key={section}>
              <a
                className={styles.contentsLink}
                href={`#settings-${section}`}
                aria-current={section === current || undefined}
              >
                {strings.settings.sections[section]}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div ref={body} className={styles.body}>
        <div className={styles.column}>
          <h2 id="settings-title" className={styles.title}>
            {strings.settings.title}
          </h2>
          {sections.length === 0 && (
            <p className={styles.none}>{strings.settings.noMatch(query)}</p>
          )}
          {sections.map(({ section, ids, extras }) => (
            <section
              key={section}
              id={`settings-${section}`}
              aria-labelledby={`settings-${section}-head`}
            >
              <h3 id={`settings-${section}-head`} className={styles.head}>
                {strings.settings.sections[section]}
              </h3>
              {ids.map((id) => (
                <Fragment key={id}>
                  {/* The Deno switches are one group: a sub-head carries what they share. */}
                  {id === ids.find(isDenoPermission) && (
                    <>
                      <h4 className={styles.subhead}>{strings.settings.denoPermissions.title}</h4>
                      <p className={styles.subheadHelp}>{strings.settings.denoPermissions.help}</p>
                    </>
                  )}
                  <SettingRow id={id} themes={themes} />
                </Fragment>
              ))}
              {extras && (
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

/**
 * The section whose head was last scrolled past the top of the page, for the index.
 * At the very end the last section counts, even when it is too short to reach the top.
 * @param body the scrolling column
 * @param shown the sections shown, joined, so a search measures again
 */
function useSectionInView(body: RefObject<HTMLDivElement | null>, shown: string): string | null {
  const [current, setCurrent] = useState<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `shown` is the trigger: the sections changed.
  useEffect(() => {
    const el = body.current;
    if (!el) return;
    const update = () => {
      const sections = [...el.querySelectorAll<HTMLElement>('section[id^="settings-"]')];
      const line = el.getBoundingClientRect().top + 48;
      const atEnd = el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
      const passed = sections.filter((s) => s.getBoundingClientRect().top <= line);
      const section = atEnd ? sections.at(-1) : (passed.at(-1) ?? sections[0]);
      setCurrent(section ? section.id.slice('settings-'.length) : null);
    };
    update();
    el.addEventListener('scroll', update);
    return () => el.removeEventListener('scroll', update);
  }, [body, shown]);
  return current;
}

function isDenoPermission(id: SettingId): boolean {
  return (DENO_PERMISSIONS as readonly SettingId[]).includes(id);
}

/** What the rows that act instead of storing answer to in search, by section. */
const EXTRA_TEXT: Partial<Record<SectionId, string>> = {
  appearance: `${strings.settings.themesFolder} ${strings.settings.reloadThemes} ${strings.settings.themesKeywords}`,
  run: `${strings.commands['env.global']} ${strings.settings.globalEnvHelp}`,
  runtimes: `${strings.settings.detected} ${strings.settings.detectedHelp} ${strings.settings.scanAgain} ${strings.settings.remove}`,
};

/** A row: label, key and help on the left, the control on the right, and anything wide below. */
function Row({
  labelId,
  label,
  control,
  settingKey,
  help,
  children,
  below,
}: {
  labelId: string;
  label: string;
  /** The id of the row's one form control, so a click on the label reaches it. */
  control?: string;
  settingKey?: string;
  help?: string;
  children: ReactNode;
  below?: ReactNode;
}) {
  const Label = control ? 'label' : 'span';
  return (
    <div className={styles.row}>
      <div className={styles.text}>
        <Label id={labelId} className={styles.label} htmlFor={control}>
          {label}
        </Label>
        {settingKey && <code className={styles.key}>{settingKey}</code>}
        {help && (
          <p id={`${settingKey ?? labelId}-help`} className={styles.help}>
            {help}
          </p>
        )}
      </div>
      <div className={styles.control}>{children}</div>
      {below && <div className={styles.below}>{below}</div>}
    </div>
  );
}

function SettingRow({ id, themes }: { id: SettingId; themes: Themes }) {
  const controller = useController();
  const themeOptions = useStore(themes.state, (s) => s.options);
  // Like the theme, the shell's choices are only known at run time: the detected shells.
  const shells = useShells(id === 'terminal.shell');
  const shell = useStore(controller.settings, (s) => s['terminal.shell']);
  const item: { label: string; help?: string } = strings.settings.items[id];
  const rescan =
    id.startsWith('runtimes.') && id.endsWith('Path') ? () => void controller.init() : undefined;
  const options =
    id === 'appearance.theme'
      ? themeOptions.map((o) => [o.id, o.name] as const)
      : id === 'terminal.shell'
        ? shellOptions(shells, shell)
        : undefined;
  return (
    <Row labelId={`${id}-label`} label={item.label} control={id} settingKey={id} help={item.help}>
      <SettingControl id={id} onSaved={rescan} options={options} />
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
        label={plainTitle(strings.commands['env.global'])}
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
    <Row
      labelId="detected"
      label={strings.settings.detected}
      help={strings.settings.detectedHelp}
      below={
        <ul className={styles.runtimes} aria-labelledby="detected">
          {runtimes?.map((r) => (
            <li key={r.path} className={styles.runtime}>
              <div className={styles.runtimeText}>
                <span className={styles.runtimeName}>
                  {r.name} {r.version.major}.{r.version.minor}.{r.version.patch}
                </span>
                <span className={styles.foundBy}>{strings.settings.foundBy(r.foundBy)}</span>
                {/* Paths wrap instead of being cut: this is where you check which binary runs. */}
                <code className={styles.runtimePath} dir="ltr">
                  {r.path}
                </code>
              </div>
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
      }
    >
      <button
        type="button"
        className={styles.button}
        disabled={runtimes === null}
        onClick={() => void controller.init()}
      >
        {runtimes === null ? strings.strip.scanning : strings.settings.scanAgain}
      </button>
    </Row>
  );
}
