import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import { AuthLayout } from '@/components/AuthLayout';
import { Field, PrimaryButton, SecondaryLink } from '@/components/form';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<ApiError | Error | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);

    try {
      await login({ username, password });
      // Send them where they were originally headed, if a guard bounced them here.
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from ?? '/browse', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setBusy(false);
    }
  }

  // Field-level errors sit under the field they belong to; anything else is a
  // whole-form problem and goes above the button.
  const fieldErrors = error instanceof ApiError ? error.fieldErrors : null;
  const formError = error && !fieldErrors ? error.message : null;

  return (
    <AuthLayout>
      <h1 className="font-display text-3xl font-medium text-ink">Sign in</h1>
      <p className="mt-2 text-sm text-stone">Use your username or the email you signed up with.</p>

      <form onSubmit={handleSubmit} noValidate className="mt-8 flex flex-col gap-5">
        <Field
          id="username"
          label="Username or email"
          value={username}
          onChange={setUsername}
          autoComplete="username"
          error={fieldErrors?.username}
        />

        <Field
          id="password"
          label="Password"
          type="password"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
          error={fieldErrors?.password}
        />

        {formError && (
          <p role="alert" className="rounded-lg bg-rose-soft px-3 py-2 text-sm text-rose">
            {formError}
          </p>
        )}

        <PrimaryButton type="submit" busy={busy} busyLabel="Signing in…">
          Sign in
        </PrimaryButton>
      </form>

        <div className="mt-6">
        <div className="relative flex py-2 items-center">
          <div className="flex-grow border-t border-line"></div>
          <span className="flex-shrink mx-4 text-xs text-stone uppercase">or</span>
          <div className="flex-grow border-t border-line"></div>
        </div>
        <a
          href="http://localhost:5000/api/auth/42"
          // href="http://10.13.5.2:5000/api/auth/42"
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-black px-4 py-2.5 text-sm font-medium text-white transition hover:bg-gray-800"
        >
          Sign in with 42 Intra
        </a>
      </div>

      <p className="mt-4 text-sm">
        <Link
          to="/forgot-password"
          className="text-stone underline underline-offset-4 hover:text-ink"
        >
          Forgot your password?
        </Link>
      </p>

      {/* A first-time visitor lands on this page too, so creating an account gets
          real weight instead of being a link buried in a sentence. */}
      <div className="mt-10 border-t border-line pt-6">
        <p className="text-sm text-stone">New to Matcha?</p>
        <SecondaryLink to="/register">Create an account</SecondaryLink>
      </div>
    </AuthLayout>
  );
}
