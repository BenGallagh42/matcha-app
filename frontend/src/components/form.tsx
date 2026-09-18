/**
 * Form primitives, so every screen gets the same label placement, error
 * placement, focus ring and touch height without re-deriving them each time.
 *
 * Rules baked in here rather than left to each page:
 *   - the label sits above the input, always visible (a placeholder is not a label)
 *   - the error sits under the field it belongs to, never in a lump at the top
 *   - the error is wired with aria-describedby so it is announced, not just seen
 *   - password fields get a show/hide toggle
 *   - every target clears 44px
 */

import { useState } from 'react';
import type { InputHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CheckIcon, EyeIcon, EyeSlashIcon } from '@phosphor-icons/react';
import { PASSWORD_RULES } from '@/lib/validation';

interface FieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Validation runs on blur, not on every keystroke - correcting someone mid-word is hostile. */
  onBlur?: () => void;
  type?: InputHTMLAttributes<HTMLInputElement>['type'];
  autoComplete?: string;
  /** Persistent guidance, shown whether or not there is an error. */
  hint?: string;
  error?: string;
  /** Upper bound for a date field, so the picker greys out what is refused anyway. */
  max?: string;
}

export function Field({
  id,
  label,
  value,
  onChange,
  onBlur,
  type = 'text',
  autoComplete,
  hint,
  error,
  max,
}: FieldProps) {
  const [revealed, setRevealed] = useState(false);

  const isPassword = type === 'password';
  const inputType = isPassword && revealed ? 'text' : type;

  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>

      <div className="relative">
        <input
          id={id}
          type={inputType}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          autoComplete={autoComplete}
          max={max}
          aria-invalid={Boolean(error)}
          aria-describedby={[errorId, hintId].filter(Boolean).join(' ') || undefined}
          className={[
            'min-h-11 w-full rounded-lg border bg-surface px-3.5 text-base text-ink',
            'transition-colors duration-150 placeholder:text-stone/60',
            isPassword ? 'pr-12' : '',
            error ? 'border-rose' : 'border-line hover:border-stone/50',
          ].join(' ')}
        />

        {isPassword && (
          <button
            type="button"
            onClick={() => setRevealed((current) => !current)}
            // Label says what the button will do, not what state it is in.
            aria-label={revealed ? 'Hide password' : 'Show password'}
            className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-stone transition-colors duration-150 hover:text-ink"
          >
            {revealed ? <EyeSlashIcon size={20} /> : <EyeIcon size={20} />}
          </button>
        )}
      </div>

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

interface SelectProps<T extends string> {
  id: string;
  label: string;
  value: T | '';
  onChange: (value: T) => void;
  options: ReadonlyArray<{ value: T; label: string }>;
  /** Shown as the first, unselectable entry when nothing is chosen yet. */
  placeholder: string;
  hint?: string;
  error?: string;
}

export function Select<T extends string>({
  id,
  label,
  value,
  onChange,
  options,
  placeholder,
  hint,
  error,
}: SelectProps<T>) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>

      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
        aria-invalid={Boolean(error)}
        aria-describedby={[errorId, hintId].filter(Boolean).join(' ') || undefined}
        className={[
          'min-h-11 w-full rounded-lg border bg-surface px-3 text-base text-ink',
          'transition-colors duration-150',
          error ? 'border-rose' : 'border-line hover:border-stone/50',
        ].join(' ')}
      >
        <option value="" disabled>
          {placeholder}
        </option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>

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

interface TextareaProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  rows?: number;
  maxLength?: number;
  hint?: string;
  error?: string;
}

export function Textarea({
  id,
  label,
  value,
  onChange,
  onBlur,
  rows = 4,
  maxLength,
  hint,
  error,
}: TextareaProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-ink">
          {label}
        </label>
        {maxLength && (
          // Tabular figures stop the counter shifting width as digits change.
          <span className="font-mono text-xs tabular-nums text-stone">
            {value.length}/{maxLength}
          </span>
        )}
      </div>

      <textarea
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        rows={rows}
        maxLength={maxLength}
        aria-invalid={Boolean(error)}
        aria-describedby={[errorId, hintId].filter(Boolean).join(' ') || undefined}
        className={[
          'w-full resize-y rounded-lg border bg-surface px-3.5 py-2.5 text-base text-ink',
          'transition-colors duration-150',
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

/**
 * Live checklist of the password policy.
 *
 * Showing the rules up front and ticking them off beats rejecting the form after
 * submission, especially here: the backend's policy is strict enough that
 * guessing costs several attempts.
 */
export function PasswordChecklist({ password }: { password: string }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {PASSWORD_RULES.map((rule) => {
        const met = rule.isMet(password);
        return (
          <li key={rule.id} className="flex items-center gap-2 text-xs">
            <span
              aria-hidden="true"
              className={[
                'flex size-4 shrink-0 items-center justify-center rounded-full transition-colors duration-150',
                met ? 'bg-matcha text-white' : 'border border-line',
              ].join(' ')}
            >
              {met && <CheckIcon size={10} weight="bold" />}
            </span>
            {/* Never colour alone: the wording states whether the rule is met. */}
            <span className={met ? 'text-stone' : 'text-ink'}>{rule.label}</span>
            <span className="sr-only">{met ? ' - met' : ' - not met yet'}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Whole-form failure: shown above the submit button, never instead of field errors. */
export function FormError({ message }: { message: string }) {
  return (
    <p role="alert" className="rounded-lg bg-rose-soft px-3 py-2 text-sm text-rose">
      {message}
    </p>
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
      // Scale on press is the one bit of motion here: it confirms the tap landed.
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
