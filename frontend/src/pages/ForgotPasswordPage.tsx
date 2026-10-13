import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { EnvelopeSimpleIcon } from '@phosphor-icons/react';
import * as authApi from '@/api/auth.api';
import { AuthLayout } from '@/components/AuthLayout';
import { Field, FormError, PrimaryButton } from '@/components/form';
import { validateEmail } from '@/lib/validation';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    const message = validateEmail(email);
    if (message) {
      setFieldError(message);
      document.getElementById('email')?.focus();
      return;
    }

    setBusy(true);
    try {
      await authApi.requestPasswordReset(email.trim());
      setSent(true);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'The reset request failed for an unknown reason.'
      );
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <AuthLayout>
        <span className="flex size-12 items-center justify-center rounded-full bg-matcha-soft text-matcha-deep">
          <EnvelopeSimpleIcon size={24} />
        </span>
        <h1 className="mt-5 font-display text-3xl font-medium text-ink">Check your email</h1>

        {/* Deliberately does not confirm whether the account exists. The backend
            answers identically either way, and saying more here would undo that:
            it would turn this form into a way to test which emails are registered. */}
        <p className="mt-3 text-sm text-stone">
          If <span className="font-medium text-ink">{email.trim()}</span> belongs to an account, a
          reset link is on its way. The link works for one hour.
        </p>
        <p className="mt-3 text-sm text-stone">Nothing after a few minutes? Check your spam folder.</p>

        {/* Shown to everyone, so it reveals nothing about this address: an account
            created with 42 has no password, so no link is ever sent for it. */}
        <p className="mt-3 text-sm text-stone">
          Created your account with 42? No link will arrive, because that account has no password.{' '}
          <Link to="/login" className="text-ink underline underline-offset-4 hover:text-matcha-deep">
            Sign in with 42
          </Link>{' '}
          instead.
        </p>

        <Link
          to="/login"
          className="mt-8 flex min-h-11 items-center justify-center rounded-lg bg-matcha px-4 text-sm font-medium text-white transition-[transform,background-color] duration-150 hover:bg-matcha-deep active:scale-[0.97]"
        >
          Back to sign in
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <h1 className="font-display text-3xl font-medium text-ink">Reset your password</h1>
      <p className="mt-2 text-sm text-stone">
        Enter the email you signed up with and we will send you a link.
      </p>
      <p className="mt-2 text-sm text-stone">
        Created your account with 42? There is no password to reset -{' '}
        <Link to="/login" className="text-ink underline underline-offset-4 hover:text-matcha-deep">
          use Sign in with 42
        </Link>
        .
      </p>

      <form onSubmit={handleSubmit} noValidate className="mt-8 flex flex-col gap-5">
        <Field
          id="email"
          label="Email"
          type="email"
          value={email}
          onChange={(value) => {
            setEmail(value);
            setFieldError(undefined);
          }}
          onBlur={() => setFieldError(validateEmail(email) ?? undefined)}
          autoComplete="email"
          error={fieldError}
        />

        {formError && <FormError message={formError} />}

        <PrimaryButton type="submit" busy={busy} busyLabel="Sending the link…">
          Send reset link
        </PrimaryButton>
      </form>

      <p className="mt-6 text-sm">
        <Link to="/login" className="text-stone underline underline-offset-4 hover:text-ink">
          Back to sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
