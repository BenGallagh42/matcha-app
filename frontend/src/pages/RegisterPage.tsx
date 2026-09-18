import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { EnvelopeSimpleIcon } from '@phosphor-icons/react';
import * as authApi from '@/api/auth.api';
import { ApiError } from '@/api/client';
import { AuthLayout } from '@/components/AuthLayout';
import { Field, FormError, PasswordChecklist, PrimaryButton } from '@/components/form';
import {
  validateEmail,
  validateName,
  validatePassword,
  validateUsername,
} from '@/lib/validation';

type FieldName = 'email' | 'username' | 'firstName' | 'lastName' | 'password' | 'confirmation';

const EMPTY_FORM: Record<FieldName, string> = {
  email: '',
  username: '',
  firstName: '',
  lastName: '',
  password: '',
  confirmation: '',
};

/**
 * Visual order of the fields, which is not the key order of EMPTY_FORM.
 * Focus after a failed submit has to land on the first field the user can *see*
 * is wrong, otherwise it jumps past earlier errors to one further down the page.
 */
const FIELD_ORDER: FieldName[] = [
  'firstName',
  'lastName',
  'username',
  'email',
  'password',
  'confirmation',
];

export default function RegisterPage() {
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);

  function setField(name: FieldName, value: string) {
    setForm((current) => ({ ...current, [name]: value }));
    // Clear the error as soon as they start fixing it, rather than leaving red
    // text sitting under a field they are actively correcting.
    setErrors((current) => ({ ...current, [name]: undefined }));
  }

  function validateField(name: FieldName): string | null {
    switch (name) {
      case 'email':
        return validateEmail(form.email);
      case 'username':
        return validateUsername(form.username);
      case 'firstName':
        return validateName(form.firstName, 'First name');
      case 'lastName':
        return validateName(form.lastName, 'Last name');
      case 'password':
        return validatePassword(form.password);
      case 'confirmation':
        return form.confirmation !== form.password ? 'The two passwords do not match.' : null;
    }
  }

  /** Runs on blur: correcting someone mid-word is hostile, correcting them after is helpful. */
  function handleBlur(name: FieldName) {
    // Tabbing past an empty confirmation box is not a typo yet, so stay quiet
    // until there is something to compare against.
    if (name === 'confirmation' && !form.confirmation) {
      setErrors((current) => ({ ...current, confirmation: undefined }));
      return;
    }
    const message = validateField(name);
    setErrors((current) => ({ ...current, [name]: message ?? undefined }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    const nextErrors: Partial<Record<FieldName, string>> = {};
    for (const name of FIELD_ORDER) {
      const message = validateField(name);
      if (message) nextErrors[name] = message;
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      // Send focus to the first problem so keyboard and screen reader users are
      // not left hunting for it.
      const firstInvalid = FIELD_ORDER.find((name) => nextErrors[name]);
      if (firstInvalid) document.getElementById(firstInvalid)?.focus();
      return;
    }

    setBusy(true);
    try {
      await authApi.register({
        email: form.email.trim(),
        username: form.username.trim(),
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        password: form.password,
      });
      setRegisteredEmail(form.email.trim());
    } catch (err) {
      // The server checks things the browser cannot, notably its list of ~1000
      // common passwords, and whether the username or email is already taken.
      if (err instanceof ApiError && err.fieldErrors) {
        setErrors(err.fieldErrors as Partial<Record<FieldName, string>>);
      } else if (err instanceof Error) {
        setFormError(err.message);
      } else {
        setFormError('Registration failed for an unknown reason.');
      }
    } finally {
      setBusy(false);
    }
  }

  // Success is its own screen: the account exists but cannot be used until the
  // email is confirmed, and saying so plainly prevents a confused login attempt.
  if (registeredEmail) {
    return (
      <AuthLayout>
        <span className="flex size-12 items-center justify-center rounded-full bg-matcha-soft text-matcha-deep">
          <EnvelopeSimpleIcon size={24} />
        </span>

        <h1 className="mt-5 font-display text-3xl font-medium text-ink">Confirm your email</h1>
        <p className="mt-3 text-sm text-stone">
          We sent a link to <span className="font-medium text-ink">{registeredEmail}</span>. Open it
          to activate your account - you cannot sign in until you do.
        </p>
        <p className="mt-3 text-sm text-stone">
          Nothing arrived after a few minutes? Check your spam folder.
        </p>

        <Link
          to="/login"
          className="mt-8 flex min-h-11 items-center justify-center rounded-lg bg-matcha px-4 text-sm font-medium text-white transition-[transform,background-color] duration-150 hover:bg-matcha-deep active:scale-[0.97]"
        >
          Go to sign in
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <h1 className="font-display text-3xl font-medium text-ink">Create your account</h1>
      <p className="mt-2 text-sm text-stone">Takes a minute. You can fill in your profile after.</p>

      <form onSubmit={handleSubmit} noValidate className="mt-8 flex flex-col gap-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            id="firstName"
            label="First name"
            value={form.firstName}
            onChange={(value) => setField('firstName', value)}
            onBlur={() => handleBlur('firstName')}
            autoComplete="given-name"
            error={errors.firstName}
          />
          <Field
            id="lastName"
            label="Last name"
            value={form.lastName}
            onChange={(value) => setField('lastName', value)}
            onBlur={() => handleBlur('lastName')}
            autoComplete="family-name"
            error={errors.lastName}
          />
        </div>

        <Field
          id="username"
          label="Username"
          value={form.username}
          onChange={(value) => setField('username', value)}
          onBlur={() => handleBlur('username')}
          autoComplete="username"
          hint="Letters, numbers and underscores. This is what other people see."
          error={errors.username}
        />

        <Field
          id="email"
          label="Email"
          type="email"
          value={form.email}
          onChange={(value) => setField('email', value)}
          onBlur={() => handleBlur('email')}
          autoComplete="email"
          hint="We send one link here to activate your account."
          error={errors.email}
        />

        <div className="flex flex-col gap-3">
          <Field
            id="password"
            label="Password"
            type="password"
            value={form.password}
            onChange={(value) => setField('password', value)}
            onBlur={() => handleBlur('password')}
            autoComplete="new-password"
            error={errors.password}
          />
          <PasswordChecklist password={form.password} />
        </div>

        <Field
          id="confirmation"
          label="Confirm password"
          type="password"
          value={form.confirmation}
          onChange={(value) => setField('confirmation', value)}
          onBlur={() => handleBlur('confirmation')}
          autoComplete="new-password"
          error={errors.confirmation}
        />

        {formError && <FormError message={formError} />}

        <PrimaryButton type="submit" busy={busy} busyLabel="Creating your account…">
          Create account
        </PrimaryButton>
      </form>

      <p className="mt-6 text-sm text-stone">
        Already have an account?{' '}
        <Link to="/login" className="text-matcha-deep underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
