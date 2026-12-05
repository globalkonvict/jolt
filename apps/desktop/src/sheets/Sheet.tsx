// Sheet.tsx: the one floating surface: palette, shortcuts, snippets, environment.
//
// Why it exists: the M3 shape brief allows one floating style, not four. A
// sheet is a native modal <dialog> (focus stays inside, the page behind is
// inert) on the raised ground with a hairline and no shadow (DESIGN.md, the
// Paper Rule). Escape, a click outside or its Close button closes it, and
// focus goes back where it was. While a form holds unsaved text, a click
// outside does nothing, so a stray click cannot throw away pasted values.
// Talks to: the controller (closing), the sheet bodies that render inside.

import { X } from 'lucide-react';
import { type ReactNode, useEffect, useRef } from 'react';
import { useController } from '../state/context';
import { plainTitle, strings } from '../strings';
import styles from './Sheet.module.css';

/** Props for {@link Sheet}. */
export interface SheetProps {
  /** The dialog's accessible name; also its visible heading unless `hideTitle`. */
  title: string;
  /** A file name that ends the heading, set as written in the mono rather than in label capitals. */
  subject?: string;
  /** Hide the heading when the first control already says what the sheet is (the palette). */
  hideTitle?: boolean;
  /** The body. */
  children: ReactNode;
  /** Wider sheets hold a list beside a preview. */
  wide?: boolean;
  /** Unsaved text in the sheet: a click outside does not close it. */
  dirty?: boolean;
  /** Show a Close button at the top right, for a sheet with no Close or Cancel of its own. */
  closeButton?: boolean;
  /** Start with focus on that Close button, for a sheet whose first focusable part is a whole list. */
  focusClose?: boolean;
  /** Called on Escape first; returning true means the sheet stepped back and stays open. */
  onEscape?(): boolean;
}

/** A floating sheet under the strip. */
export function Sheet(props: SheetProps) {
  const { title, subject, hideTitle, children, wide, dirty, closeButton, focusClose, onEscape } =
    props;
  const controller = useController();
  const dialog = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once, when the sheet opens.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    dialog.current?.showModal();
    if (focusClose) closeRef.current?.focus();
    return () => {
      // The dialog is removed, not closed, so give focus back by hand.
      if (before?.isConnected) before.focus();
    };
  }, []);

  const close = () => controller.openSheet(null);
  return (
    <dialog
      ref={dialog}
      className={styles.sheet}
      data-wide={wide || undefined}
      aria-labelledby="sheet-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!onEscape?.()) close();
      }}
      // A click on the backdrop lands on the dialog itself.
      onMouseDown={(event) => event.target === dialog.current && !dirty && close()}
    >
      <h2 id="sheet-title" className={hideTitle ? 'visually-hidden' : styles.title}>
        {plainTitle(title)}
        {subject && <span className={styles.subject}> {subject}</span>}
      </h2>
      {children}
      {/* Last in the DOM, so opening a sheet still focuses its first field; drawn at the top right. */}
      {closeButton && (
        <button
          ref={closeRef}
          type="button"
          className={styles.close}
          aria-label={strings.sheet.close}
          title={strings.sheet.close}
          onClick={close}
        >
          <X size={14} aria-hidden="true" />
        </button>
      )}
    </dialog>
  );
}
