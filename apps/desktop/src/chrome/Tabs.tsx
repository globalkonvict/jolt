// Tabs.tsx: the open tabs in the top strip, with new, close and rename.
//
// Why it exists: BUILD_BRIEF section 3.1 asks for multiple tabs. They follow
// the WAI-ARIA tabs pattern (https://www.w3.org/WAI/ARIA/apg/patterns/tabs/):
// one tab stop, Left and Right (and Home, End) move and show, Delete closes.
// The close buttons are for the mouse; the keyboard closes with Delete or
// Cmd/Ctrl+W, so the tablist holds only tabs. F2 or a double-click renames
// in place. When tabs overflow, a "+N" marker at each clipped edge says how
// many are hidden there.
// Talks to: the controller.

import { Plus, X } from 'lucide-react';
import { type KeyboardEvent, type RefObject, useEffect, useRef, useState } from 'react';
import { newTabWithFocus } from '../commands/registry';
import { useController } from '../state/context';
import { useStore } from '../state/store';
import { strings } from '../strings';
import styles from './Tabs.module.css';

/** The tab list. */
export function Tabs() {
  const controller = useController();
  const tabs = useStore(controller.app, (s) => s.tabs);
  const activeId = useStore(controller.app, (s) => s.activeId);
  const renaming = useStore(controller.app, (s) => s.renaming);
  const list = useRef<HTMLDivElement>(null);
  const hidden = useHiddenTabs(list, tabs.map((t) => t.filename).join('\n'));

  // Keep the shown tab in view when there are more than fit.
  useEffect(() => {
    list.current
      ?.querySelector(`[data-tab="${CSS.escape(activeId)}"]`)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeId]);

  // After a rename or a close the tab's button is drawn on the next frame, so focus waits for it.
  const focusTab = (id: string, nextFrame = false) => {
    const focus = () =>
      list.current
        ?.querySelector<HTMLElement>(`[data-tab="${CSS.escape(id)}"] [role="tab"]`)
        ?.focus();
    if (nextFrame) requestAnimationFrame(focus);
    else focus();
  };

  const onKey = (event: KeyboardEvent, index: number) => {
    const moves: Record<string, number> = {
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      Home: 0,
      End: tabs.length - 1,
    };
    if (event.key in moves) {
      const next = tabs[(moves[event.key] + tabs.length) % tabs.length];
      controller.activate(next.id);
      focusTab(next.id);
    } else if (event.key === 'Delete') {
      controller.closeTab(tabs[index].id);
      focusTab(controller.app.get().activeId, true);
    } else return;
    event.preventDefault();
  };

  return (
    <div className={styles.strip}>
      <MoreMarker ids={hidden.left} pick={(ids) => ids.at(-1)} />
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
        {tabs.map((tab, index) => {
          const active = tab.id === activeId;
          return (
            <div
              key={tab.id}
              data-tab={tab.id}
              className={styles.tab}
              data-active={active || undefined}
            >
              {renaming === tab.id ? (
                <RenameField
                  tabId={tab.id}
                  filename={tab.filename}
                  onDone={() => focusTab(tab.id, true)}
                />
              ) : (
                <button
                  type="button"
                  role="tab"
                  aria-selected={active}
                  tabIndex={active ? 0 : -1}
                  className={styles.name}
                  title={`${tab.filename}\n${strings.tabs.renameHint}`}
                  onClick={() => {
                    controller.activate(tab.id);
                    controller.showScreen('workspace');
                  }}
                  onDoubleClick={() => controller.startRename(tab.id)}
                  onAuxClick={(event) => event.button === 1 && controller.closeTab(tab.id)}
                  onKeyDown={(event) => onKey(event, index)}
                >
                  {tab.filename}
                </button>
              )}
              <button
                type="button"
                className={styles.close}
                tabIndex={-1}
                aria-hidden="true"
                title={strings.tabs.close(tab.filename)}
                onClick={() => controller.closeTab(tab.id)}
              >
                <X size={12} />
              </button>
            </div>
          );
        })}
      </div>
      <MoreMarker ids={hidden.right} pick={(ids) => ids[0]} />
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
function MoreMarker({ ids, pick }: { ids: string[]; pick(ids: string[]): string | undefined }) {
  const controller = useController();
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
        if (id) controller.activate(id);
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
