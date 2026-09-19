import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ApiError } from '@/api/client';
import { clearSessionEnded, wasSessionEnded } from '@/api/token';
import { useAuth } from '@/context/AuthContext';
import { AuthLayout } from '@/components/AuthLayout';
import { Field, PrimaryButton, SecondaryLink } from '@/components/form';

/** The 42 sign-in reports a failure by sending the browser back here with ?error=. */
function describeOAuthError(raw: string | null): string | null {
  if (!raw) return null;
  if (raw === 'access_denied') {
    return 'You declined on 42, so nothing was shared and nobody is signed in.';
  }
  // It comes from the address bar: React escapes it, and the cap keeps it a message.
  return `Signing in with 42 failed: ${raw.slice(0, 200)}`;
}

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<ApiError | Error | null>(() => {
    const message = describeOAuthError(searchParams.get('error'));
    if (message) return new Error(message);
    if (wasSessionEnded()) {
      return new Error(
        'Your session ended: the server no longer accepts it, because it expired or is not valid. Sign in again to continue.'
      );
    }
    return null;
  });

  // Read above, dropped here: an effect, because StrictMode runs initialisers twice.
  useEffect(() => {
    clearSessionEnded();
  }, []);
  const [busy, setBusy] = useState(false);

  // Shown once, then dropped from the address bar so a refresh does not repeat it.
  useEffect(() => {
    if (!searchParams.has('error')) return;
    const next = new URLSearchParams(searchParams);
    next.delete('error');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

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
  // The server names a 42 account with code "use_42"; then its message says it all.
  const uses42 = error instanceof ApiError && error.code === 'use_42';
  // Until the backend sends that code, every refusal carries a reminder instead.
  const wrongCredentials = error instanceof ApiError && error.status === 401 && !uses42;

  // The password field is useless for that account, so the fix gets the focus.
  const fortyTwoLink = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (uses42) fortyTwoLink.current?.focus();
  }, [uses42]);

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
          <div role="alert" className="rounded-lg bg-rose-soft px-3 py-2 text-sm text-rose">
            <p>{formError}</p>
            {wrongCredentials && (
              <p className="mt-1 text-ink/80">
                Created your account with 42? It has no Matcha password - use Sign in with 42 below.
              </p>
            )}
          </div>
        )}

        <PrimaryButton type="submit" busy={busy} busyLabel="Signing in…">
          Sign in
        </PrimaryButton>
      </form>

      <p className="mt-4 text-sm">
        <Link
          to="/forgot-password"
          className="text-stone underline underline-offset-4 hover:text-ink"
        >
          Forgot your password?
        </Link>
      </p>

      <div className="mt-6 flex items-center gap-4" aria-hidden="true">
        <span className="h-px flex-1 bg-line" />
        <span className="text-xs text-stone">or</span>
        <span className="h-px flex-1 bg-line" />
      </div>

      {/* A plain link, not a router Link: the backend answers with a redirect to 42. */}
      <a
        ref={fortyTwoLink}
        href="/api/auth/42"
        className={[
          'mt-4 flex min-h-11 w-full items-center justify-center gap-3 rounded-lg border px-4 text-sm font-medium text-ink',
          'transition-[transform,border-color,background-color] duration-150 active:scale-[0.97]',
          uses42
            ? 'border-matcha bg-matcha-soft ring-2 ring-matcha/25'
            : 'border-line bg-surface hover:border-stone/50',
        ].join(' ')}
      >
        <span
          aria-hidden="true"
          className="flex h-6 w-6 items-center justify-center rounded-md bg-ink font-mono text-[11px] font-semibold text-paper"
        >
          42
        </span>
        Sign in with 42
      </a>


      {/* A first-time visitor lands on this page too, so creating an account gets
          real weight instead of being a link buried in a sentence. */}
      <div className="mt-10 border-t border-line pt-6">
        <p className="text-sm text-stone">New to Matcha?</p>
        <SecondaryLink to="/register">Create an account</SecondaryLink>
      </div>
    </AuthLayout>
  );
}
