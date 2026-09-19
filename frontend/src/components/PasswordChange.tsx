/**
 * Changing your password from the profile.
 *
 * The subject requires the details given at registration to stay editable, and
 * the password is one of them. It sits outside the main profile form because it
 * saves to its own endpoint and must not ride along with an unrelated edit.
 *
 * The current password is asked for because the server demands it: without that,
 * anyone who got hold of an open session could take the account over.
 */

import { useState } from 'react';
import type { FormEvent } from 'react';
import * as profilesApi from '@/api/profiles.api';
import { ApiError } from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import { Field, PasswordChecklist, PrimaryButton } from '@/components/form';
import { validatePassword } from '@/lib/validation';

export function PasswordChange() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  function reset() {
    setCurrent('');
    setNext('');
    setConfirmation('');
    setErrors({});
    setFormError(null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setDone(false);

    // Same policy as registration, checked here so the round trip is not needed
    // to learn the password is too short.
    const found: Record<string, string> = {};
    if (!current) found.currentPassword = 'Enter your current password.';
    const policy = validatePassword(next);
    if (policy) found.newPassword = policy;
    if (next && confirmation !== next) found.confirmPassword = 'The two passwords do not match.';
    if (current && next && current === next) {
      found.newPassword = 'Choose a password different from your current one.';
    }

    if (Object.keys(found).length > 0) {
      setErrors(found);
      document.getElementById(Object.keys(found)[0])?.focus();
      return;
    }
    setErrors({});

    setBusy(true);
    try {
      await profilesApi.changePassword({ currentPassword: current, newPassword: next });
      reset();
      setOpen(false);
      setDone(true);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Your password could not be changed.';
      // Someone who signed up with 42 often types their 42 password here. Once the
      // server names that case with "use_42", its own message is enough.
      setFormError(
        err instanceof ApiError && err.status === 403 && err.code !== 'use_42'
          ? `${message} If you created your account with 42, it has no Matcha password: your 42 password is never shared with us.`
          : message
      );
    } finally {
      setBusy(false);
    }
  }

  // An account created with 42 signs in through 42 only: there is nothing to change.
  if (user?.hasPassword === false) {
    return (
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium text-ink">Password</span>
        <p className="text-sm text-stone">
          You sign in with your 42 account, so there is no Matcha password to change. Your 42
          password is never shared with us - change it on the 42 intranet.
        </p>
      </div>
    );
  }

  if (!open) {
    return (
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium text-ink">Password</span>
        {done && (
          <p role="status" className="text-sm text-matcha-deep">
            Your password has been changed. Your next sign-in uses the new one.
          </p>
        )}
        <button
          type="button"
          onClick={() => {
            setDone(false);
            setOpen(true);
          }}
          className="min-h-11 w-fit rounded-lg border border-line px-4 text-sm font-medium text-ink transition-[transform,border-color] duration-150 hover:border-stone/50 active:scale-[0.97]"
        >
          Change password
        </button>
      </div>
    );
  }

  return (
    // Its own form: submitting this must not save the profile, and saving the
    // profile must not submit this.
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
      <span className="text-sm font-medium text-ink">Change your password</span>

      <Field
        id="currentPassword"
        label="Current password"
        type="password"
        value={current}
        onChange={setCurrent}
        autoComplete="current-password"
        error={errors.currentPassword}
      />

      <div className="flex flex-col gap-3">
        <Field
          id="newPassword"
          label="New password"
          type="password"
          value={next}
          onChange={setNext}
          autoComplete="new-password"
          error={errors.newPassword}
        />
        <PasswordChecklist password={next} />
      </div>

      <Field
        id="confirmPassword"
        label="Repeat the new password"
        type="password"
        value={confirmation}
        onChange={setConfirmation}
        autoComplete="new-password"
        error={errors.confirmPassword}
      />

      {formError && (
        <p role="alert" className="rounded-lg bg-rose-soft px-3 py-2 text-sm text-rose">
          {formError}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <PrimaryButton type="submit" busy={busy} busyLabel="Changing…">
          Change password
        </PrimaryButton>
        <button
          type="button"
          onClick={() => {
            reset();
            setOpen(false);
          }}
          className="min-h-11 rounded-lg border border-line px-4 text-sm font-medium text-ink transition-[transform,border-color] duration-150 hover:border-stone/50 active:scale-[0.97]"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
