/**
 * Landing point for the link in the password reset email.
 *
 * The backend mails `${CLIENT_URL}/reset-password?token=...`, so this route name
 * is fixed — renaming it breaks every link already sent.
 */

import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useSearchParams } from 'react-router-dom';
import { CheckCircleIcon, WarningCircleIcon } from '@phosphor-icons/react';
import * as authApi from '@/api/auth.api';
import { ApiError } from '@/api/client';
import { AuthLayout } from '@/components/AuthLayout';
import { Field, FormError, PasswordChecklist, PrimaryButton } from '@/components/form';
import { validatePassword } from '@/lib/validation';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');

  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [passwordError, setPasswordError] = useState<string | undefined>();
  const [confirmationError, setConfirmationError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    const policyError = validatePassword(password);
    const matchError = password !== confirmation ? 'The two passwords do not match.' : undefined;

    if (policyError || matchError) {
      setPasswordError(policyError ?? undefined);
      setConfirmationError(matchError);
      document.getElementById(policyError ? 'password' : 'confirmation')?.focus();
      return;
    }

    setBusy(true);
    try {
      await authApi.confirmPasswordReset({ token: token as string, newPassword: password });
      setDone(true);
    } catch (err) {
      // Covers an expired token, an already-used token, and the server's list of
      // common passwords — each of which has its own wording worth showing.
      if (err instanceof ApiError && err.fieldErrors?.newPassword) {
        setPasswordError(err.fieldErrors.newPassword);
      } else if (err instanceof Error) {
        setFormError(err.message);
      } else {
        setFormError('The password could not be reset, and no reason was given.');
      }
    } finally {
      setBusy(false);
    }
  }

  // No token in the URL: the form cannot work, so don't show one.
  if (!token) {
    return (
      <AuthLayout>
        <span className="flex size-12 items-center justify-center rounded-full bg-rose-soft text-rose">
          <WarningCircleIcon size={26} />
        </span>
        <h1 className="mt-5 font-display text-3xl font-medium text-ink">This link is incomplete</h1>
        <p className="mt-3 text-sm text-stone">
          The address is missing its reset token, so there is nothing to reset. Links can get cut
          short when an email client wraps them — try copying the whole link, or request a new one.
        </p>
        <Link
          to="/forgot-password"
          className="mt-8 flex min-h-11 items-center justify-center rounded-lg bg-matcha px-4 text-sm font-medium text-white transition-[transform,background-color] duration-150 hover:bg-matcha-deep active:scale-[0.97]"
        >
          Request a new link
        </Link>
      </AuthLayout>
    );
  }

  if (done) {
    return (
      <AuthLayout>
        <span className="flex size-12 items-center justify-center rounded-full bg-matcha-soft text-matcha-deep">
          <CheckCircleIcon size={26} />
        </span>
        <h1 className="mt-5 font-display text-3xl font-medium text-ink">Password changed</h1>
        <p className="mt-3 text-sm text-stone">Sign in with your new password.</p>
        <Link
          to="/login"
          className="mt-8 flex min-h-11 items-center justify-center rounded-lg bg-matcha px-4 text-sm font-medium text-white transition-[transform,background-color] duration-150 hover:bg-matcha-deep active:scale-[0.97]"
        >
          Sign in
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <h1 className="font-display text-3xl font-medium text-ink">Choose a new password</h1>
      <p className="mt-2 text-sm text-stone">
        This link works once, and expires an hour after it was sent.
      </p>

      <form onSubmit={handleSubmit} noValidate className="mt-8 flex flex-col gap-5">
        <div className="flex flex-col gap-3">
          <Field
            id="password"
            label="New password"
            type="password"
            value={password}
            onChange={(value) => {
              setPassword(value);
              setPasswordError(undefined);
            }}
            onBlur={() => setPasswordError(validatePassword(password) ?? undefined)}
            autoComplete="new-password"
            error={passwordError}
          />
          <PasswordChecklist password={password} />
        </div>

        <Field
          id="confirmation"
          label="Confirm new password"
          type="password"
          value={confirmation}
          onChange={(value) => {
            setConfirmation(value);
            setConfirmationError(undefined);
          }}
          onBlur={() =>
            setConfirmationError(
              confirmation && confirmation !== password
                ? 'The two passwords do not match.'
                : undefined
            )
          }
          autoComplete="new-password"
          error={confirmationError}
        />

        {formError && <FormError message={formError} />}

        <PrimaryButton type="submit" busy={busy} busyLabel="Saving your password…">
          Save new password
        </PrimaryButton>
      </form>
    </AuthLayout>
  );
}
