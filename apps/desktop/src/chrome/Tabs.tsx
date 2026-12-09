// Tabs.tsx: the open tabs in the top strip, with new, close and rename.
//
// Why it exists: BUILD_BRIEF section 3.1 asks for multiple tabs. They follow
// the WAI-ARIA tabs pattern (https://www.w3.org/WAI/ARIA/apg/patterns/tabs/):
// one tab stop, Left and Right (and Home, End) move and show, Delete closes.
// The close buttons are for the mouse; the keyboard closes with Delete or
// Cmd/Ctrl+W, so the tablist holds only tabs. F2 or a double-click renames
// in place. When tabs overflow, a "+N" marker at each clipped edge says how
// many are hidden there. Settings, once opened, is one more tab at the end:
// window state, not a code tab, so it is never renamed, run or saved.
// A little over the 300-line guide: the rename field and the overflow
// measuring serve this strip alone, so they stay beside it.
// Talks to: the controller.

import { Plus, Settings, X } from 'lucide-react';
import { type KeyboardEvent, type RefObject, useEffect, useRef, useState } from 'react';
import { newTabWithFocus } from '../commands/registry';
import { useController } from '../state/context';
import { useStore } from '../state/store';
import { strings } from '../strings';
import styles from './Tabs.module.css';

/**
 * The Settings tab's `data-tab`, beside the code tabs' ids. shortcut: a code tab
 * given this very id in a hand-edited session.json would share it; switch the
 * Settings tab to an attribute of its own if that ever matters.
 */
const SETTINGS_TAB = 'settings';

// Longer than the 50-line guide (AGENTS.md): the strip's markup is one list,
// and the Settings tab shares its keys, focus and overflow handling.
/** The tab list. */
export function Tabs() {
  const controller = useController();
  const tabs = useStore(controller.app, (s) => s.tabs);
  const activeId = useStore(controller.app, (s) => s.activeId);
  const renaming = useStore(controller.app, (s) => s.renaming);
  const settingsOpen = useStore(controller.app, (s) => s.settingsOpen);
  const settingsShown = useStore(controller.app, (s) => s.screen === 'settings');
  const list = useRef<HTMLDivElement>(null);
  const names = tabs.map((t) => t.filename).concat(settingsOpen ? [SETTINGS_TAB] : []);
  const hidden = useHiddenTabs(list, names.join('\n'));
  const shownId = settingsShown ? SETTINGS_TAB : activeId;

  // Keep the shown tab in view when there are more than fit.
  useEffect(() => {
    list.current
      ?.querySelector(`[data-tab="${CSS.escape(shownId)}"]`)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [shownId]);

  // The shown tab is marked on the next frame (after a move, a rename or a close), so focus waits for it.
  const focusShown = () =>
    requestAnimationFrame(() =>
      list.current?.querySelector<HTMLElement>('[data-active] [role="tab"]')?.focus(),
    );

  /** Shows a tab by its `data-tab`: Settings, or a code tab with its code. */
  const show = (id: string) => {
    if (id === SETTINGS_TAB) return controller.showScreen('settings');
    controller.activate(id);
    controller.showScreen('workspace');
  };

  const onKey = (event: KeyboardEvent, close: () => void) => {
    const last = settingsOpen ? SETTINGS_TAB : tabs[tabs.length - 1].id;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      controller.cycleTab(event.key === 'ArrowLeft' ? -1 : 1);
    } else if (event.key === 'Home' || event.key === 'End') {
      show(event.key === 'Home' ? tabs[0].id : last);
    } else if (event.key === 'Delete') close();
    else return;
    event.preventDefault();
    focusShown();
  };

  return (
    <div className={styles.strip}>
      <MoreMarker ids={hidden.left} pick={(ids) => ids.at(-1)} show={show} />
      <div
        ref={list}
        role="tablist"
        aria-label={strings.tabs.label}
        className={styles.list}
        // A mouse wheel scrolls up and down; the strip only scrolls sideways.
        onWheel={(event) => {
          if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
            event.currentTarget.scrollLeft += event.deltaY;
          }
        }}
      >
        {tabs.map((tab) => {
          const active = tab.id === activeId && !settingsShown;
          return (
            <div
              key={tab.id}
              data-tab={tab.id}
              className={styles.tab}
              data-active={active || undefined}
            >
              {renaming === tab.id ? (
                <RenameField tabId={tab.id} filename={tab.filename} onDone={focusShown} />
              ) : (
                <button
                  type="button"
                  role="tab"
                  aria-selected={active}
                  tabIndex={active ? 0 : -1}
                  className={styles.name}
                  title={`${tab.filename}\n${strings.tabs.renameHint}`}
                  onClick={() => show(tab.id)}
                  onDoubleClick={() => controller.startRename(tab.id)}
                  onAuxClick={(event) => event.button === 1 && controller.closeTab(tab.id)}
                  onKeyDown={(event) => onKey(event, () => controller.closeTab(tab.id))}
                >
                  {tab.filename}
                </button>
              )}
              <CloseButton name={tab.filename} onClose={() => controller.closeTab(tab.id)} />
            </div>
          );
        })}
        {settingsOpen && (
          <div
            data-tab={SETTINGS_TAB}
            className={styles.tab}
            data-active={settingsShown || undefined}
          >
            <button
              type="button"
              role="tab"
              aria-selected={settingsShown}
              tabIndex={settingsShown ? 0 : -1}
              className={`${styles.name} ${styles.settings}`}
              onClick={() => show(SETTINGS_TAB)}
              onAuxClick={(event) => event.button === 1 && controller.closeSettings()}
              onKeyDown={(event) => onKey(event, controller.closeSettings)}
            >
              <Settings size={14} aria-hidden="true" />
              {strings.settings.title}
            </button>
            <CloseButton name={strings.settings.title} onClose={controller.closeSettings} />
          </div>
        )}
      </div>
      <MoreMarker ids={hidden.right} pick={(ids) => ids[0]} show={show} />
      <button
        type="button"
        className={styles.add}
        aria-label={strings.tabs.newTab}
        title={strings.tabs.newTab}
        onClick={() => {
          newTabWithFocus(controller);
          controller.showScreen('workspace');
        }}
      >
        <Plus size={14} aria-hidden="true" />
      </button>
    </div>
  );
}

/** A tab's ×: for the mouse, so it is no tab stop and is hidden from screen readers. */
function CloseButton({ name, onClose }: { name: string; onClose(): void }) {
  return (
    <button
      type="button"
      className={styles.close}
      tabIndex={-1}
      aria-hidden="true"
      title={strings.tabs.close(name)}
      onClick={onClose}
    >
      <X size={12} />
    </button>
  );
}

/**
 * Which tabs are scrolled out of view, wholly or partly, on each side of the strip.
 * @param list the tab list
 * @param names the tabs' names, so a new, closed or renamed tab measures again
 */
function useHiddenTabs(list: RefObject<HTMLDivElement | null>, names: string) {
  const [hidden, setHidden] = useState<{ left: string[]; right: string[] }>({
    left: [],
    right: [],
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: `names` is the trigger: tabs came, went or were renamed (an overflowing strip does not resize).
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const measure = () => {
      const box = el.getBoundingClientRect();
      const left: string[] = [];
      const right: string[] = [];
      for (const tab of el.querySelectorAll<HTMLElement>('[data-tab]')) {
        const r = tab.getBoundingClientRect();
        if (r.left < box.left - 1) left.push(tab.dataset.tab ?? '');
        else if (r.right > box.right + 1) right.push(tab.dataset.tab ?? '');
      }
      setHidden((before) =>
        before.left.join() === left.join() && before.right.join() === right.join()
          ? before
          : { left, right },
      );
    };
    measure();
    el.addEventListener('scroll', measure);
    const resize = new ResizeObserver(measure);
    resize.observe(el);
    return () => {
      el.removeEventListener('scroll', measure);
      resize.disconnect();
    };
  }, [list, names]);
  return hidden;
}

/**
 * "+3" at a clipped edge of the strip: says tabs are hidden there, and a click shows
 * the nearest one. For the mouse, like the close buttons; the keyboard moves with the
 * arrows and Ctrl+Tab, and screen readers hear every tab in the list.
 */
function MoreMarker({
  ids,
  pick,
  show,
}: {
  ids: string[];
  pick(ids: string[]): string | undefined;
  show(id: string): void;
}) {
  if (ids.length === 0) return null;
  return (
    <button
      type="button"
      className={styles.more}
      tabIndex={-1}
      aria-hidden="true"
      title={strings.tabs.more(ids.length)}
      onClick={() => {
        const id = pick(ids);
        if (id) show(id);
      }}
    >
      +{ids.length}
    </button>
  );
}

/** Edits a tab's name in place: Enter keeps it, Escape or leaving with an error drops it. */
function RenameField({
  tabId,
  filename,
  onDone,
}: {
  tabId: string;
  filename: string;
  /** Called once editing ends, to give focus back to the tab. */
  onDone(): void;
}) {
  const controller = useController();
  const [value, setValue] = useState(filename);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const field = input.current;
    field?.focus();
    // Select the name without its extension, as file managers do.
    field?.setSelectionRange(0, filename.lastIndexOf('.'));
  }, [filename]);

  // `refocus`: after Enter or Escape focus goes back to the tab; after a click elsewhere it stays there.
  const finish = (keep: boolean, refocus = true) => {
    if (keep && value !== filename) {
      const problem = controller.renameTab(tabId, value);
      if (problem !== null) {
        setError(problem);
        return;
      }
    }
    controller.startRename(null);
    if (refocus) onDone();
  };

  return (
    <>
      <input
        ref={input}
        className={styles.rename}
        aria-label={strings.tabs.renameLabel}
        aria-invalid={error !== null}
        aria-describedby={error ? 'rename-error' : undefined}
        title={error ?? undefined}
        value={value}
        size={Math.max(value.length, 8)}
        spellCheck={false}
        onChange={(event) => {
          setValue(event.target.value);
          setError(null);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') finish(true);
          else if (event.key === 'Escape') finish(false);
          else return;
          event.preventDefault();
          event.stopPropagation();
        }}
        onBlur={() => finish(error === null, false)}
      />
      {/* The strip has no room to show the reason; it is read out, and the field turns red. */}
      <span id="rename-error" className="visually-hidden" role="alert">
        {error}
      </span>
    </>
  );
}
