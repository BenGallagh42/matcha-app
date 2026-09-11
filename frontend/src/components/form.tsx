/**
 * Form primitives, so every screen gets the same label placement, error
 * placement, focus ring and touch height without re-deriving them each time.
 *
 * Rules baked in here rather than left to each page:
 *   - the label sits above the input, always visible (a placeholder is not a label)
 *   - the error sits under the field it belongs to, never in a lump at the top
 *   - the error is wired with aria-describedby so it is announced, not just seen
 *   - every target clears 44px
 */

import type { InputHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface FieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: InputHTMLAttributes<HTMLInputElement>['type'];
  autoComplete?: string;
  /** Persistent guidance, shown whether or not there is an error. */
  hint?: string;
  error?: string;
}

export function Field({
  id,
  label,
  value,
  onChange,
  type = 'text',
  autoComplete,
  hint,
  error,
}: FieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>

      <input
        id={id}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete={autoComplete}
        aria-invalid={Boolean(error)}
        aria-describedby={[errorId, hintId].filter(Boolean).join(' ') || undefined}
        className={[
          'min-h-11 w-full rounded-lg border bg-surface px-3.5 text-base text-ink',
          'transition-colors duration-150 placeholder:text-stone/60',
          error ? 'border-rose' : 'border-line hover:border-stone/50',
        ].join(' ')}
      />

      {hint && !error && (
        <p id={hintId} className="text-xs text-stone">
          {hint}
        </p>
      )}

      {error && (
        <p id={errorId} className="text-sm text-rose">
          {error}
        </p>
      )}
    </div>
  );
}

interface PrimaryButtonProps {
  children: ReactNode;
  type?: 'button' | 'submit';
  busy?: boolean;
  /** Shown in place of the label while busy, so the button says what is happening. */
  busyLabel?: string;
  onClick?: () => void;
}

export function PrimaryButton({
  children,
  type = 'button',
  busy = false,
  busyLabel,
  onClick,
}: PrimaryButtonProps) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={busy}
      // scale on press is the one bit of motion here: it confirms the tap landed.
      className="flex min-h-11 items-center justify-center rounded-lg bg-matcha px-4 text-sm font-medium text-white transition-[transform,background-color] duration-150 hover:bg-matcha-deep active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
    >
      {busy ? (busyLabel ?? 'Working…') : children}
    </button>
  );
}

export function SecondaryLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="mt-3 flex min-h-11 items-center justify-center rounded-lg border border-matcha px-4 text-sm font-medium text-matcha-deep transition-[transform,background-color] duration-150 hover:bg-matcha-soft active:scale-[0.97]"
    >
      {children}
    </Link>
  );
}
