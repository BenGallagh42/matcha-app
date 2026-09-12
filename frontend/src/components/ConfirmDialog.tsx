/**
 * Confirmation before something that cannot be taken back.
 *
 * Built on <dialog>, so the browser handles the focus trap, Escape to close, and
 * the backdrop. Reimplementing those by hand is how modals end up unreachable by
 * keyboard.
 *
 * It scales in from 0.95 rather than from 0, because nothing in the real world
 * appears out of nothing, and it stays centred rather than growing from the
 * trigger — a modal is not anchored to the button that opened it.
 */

import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  /** Say what will happen, including anything irreversible. */
  children: ReactNode;
  confirmLabel: string;
  /** Destructive actions get the danger colour and are visually separated. */
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  destructive = false,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;

    if (open && !element.open) {
      // showModal, not show: only the modal form traps focus and adds a backdrop.
      element.showModal();
    } else if (!open && element.open) {
      element.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialog}
      // Escape fires 'cancel'; without this the dialog closes while our state
      // still thinks it is open, and it can never be reopened.
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
      aria-labelledby="confirm-title"
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-xl border border-line bg-surface p-0 text-ink backdrop:bg-ink/40 open:animate-[fade-in_150ms_ease-out]"
    >
      <div className="flex flex-col gap-3 p-5">
        <h2 id="confirm-title" className="font-display text-xl font-medium">
          {title}
        </h2>

        <div className="text-sm text-stone">{children}</div>

        <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="min-h-11 rounded-lg border border-line px-4 text-sm font-medium text-ink transition-[transform,border-color] duration-150 hover:border-stone/50 active:scale-[0.97] disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={[
              'min-h-11 rounded-lg px-4 text-sm font-medium text-white',
              'transition-[transform,background-color] duration-150 active:scale-[0.97] disabled:opacity-60',
              destructive ? 'bg-rose hover:bg-rose/90' : 'bg-matcha hover:bg-matcha-deep',
            ].join(' ')}
          >
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
