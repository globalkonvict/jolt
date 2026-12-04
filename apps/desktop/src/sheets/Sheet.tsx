// Sheet.tsx: the one floating surface: palette, shortcuts, snippets, environment.
//
// Why it exists: the M3 shape brief allows one floating style, not four. A
// sheet is a native modal <dialog> (focus stays inside, the page behind is
// inert) on the raised ground with a hairline and no shadow (DESIGN.md, the
// Paper Rule). Escape or a click outside closes it, and focus goes back where
// it was; while a form holds unsaved text, a click outside does nothing, so a
// stray click cannot throw away pasted values.
// Talks to: the controller (closing), the sheet bodies that render inside.

import { type ReactNode, useEffect, useRef } from 'react';
import { useController } from '../state/context';
import { plainTitle } from '../strings';
import styles from './Sheet.module.css';

/** Props for {@link Sheet}. */
export interface SheetProps {
  /** The dialog's accessible name; also its visible heading unless `hideTitle`. */
  title: string;
  /** Hide the heading when the first control already says what the sheet is (the palette). */
  hideTitle?: boolean;
  /** The body. */
  children: ReactNode;
  /** Wider sheets hold a list beside a preview. */
  wide?: boolean;
  /** Unsaved text in the sheet: a click outside does not close it. */
  dirty?: boolean;
}

/** A floating sheet under the strip. */
export function Sheet({ title, hideTitle, children, wide, dirty }: SheetProps) {
  const controller = useController();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    dialog.current?.showModal();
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
        close();
      }}
      // A click on the backdrop lands on the dialog itself.
      onMouseDown={(event) => event.target === dialog.current && !dirty && close()}
    >
      <h2 id="sheet-title" className={hideTitle ? 'visually-hidden' : styles.title}>
        {plainTitle(title)}
      </h2>
      {children}
    </dialog>
  );
}
