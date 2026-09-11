/**
 * Landing point for the link in the verification email.
 *
 * The backend mails `${CLIENT_URL}/verify-email?token=...`, so this route name is
 * fixed — renaming it breaks every link already sent.
 */

import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircleIcon, WarningCircleIcon } from '@phosphor-icons/react';
import * as authApi from '@/api/auth.api';
import { AuthLayout } from '@/components/AuthLayout';

type Status = 'checking' | 'verified' | 'failed';

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');

  const [status, setStatus] = useState<Status>(token ? 'checking' : 'failed');
  const [message, setMessage] = useState<string>(
    token ? '' : 'This link is missing its token, so there is nothing to verify.'
  );

  // A token can only be redeemed once. React 18 StrictMode runs effects twice in
  // development, and without this guard the second run would spend the token and
  // report failure on a verification that actually succeeded.
  const attempted = useRef(false);

  useEffect(() => {
    if (!token || attempted.current) return;
    attempted.current = true;

    authApi
      .verifyEmail(token)
      .then(() => setStatus('verified'))
      .catch((err: unknown) => {
        setStatus('failed');
        setMessage(
          err instanceof Error
            ? err.message
            : 'The link could not be verified and gave no reason why.'
        );
      });
  }, [token]);

  if (status === 'checking') {
    return (
      <AuthLayout>
        <h1 className="font-display text-3xl font-medium text-ink">Verifying…</h1>
        <p className="mt-3 text-sm text-stone">One moment while we confirm your email address.</p>
      </AuthLayout>
    );
  }

  if (status === 'verified') {
    return (
      <AuthLayout>
        <span className="flex size-12 items-center justify-center rounded-full bg-matcha-soft text-matcha-deep">
          <CheckCircleIcon size={26} />
        </span>
        <h1 className="mt-5 font-display text-3xl font-medium text-ink">Email confirmed</h1>
        <p className="mt-3 text-sm text-stone">Your account is active. You can sign in now.</p>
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
      <span className="flex size-12 items-center justify-center rounded-full bg-rose-soft text-rose">
        <WarningCircleIcon size={26} />
      </span>
      <h1 className="mt-5 font-display text-3xl font-medium text-ink">This link did not work</h1>

      {/* The server's own wording, not a generic replacement: it distinguishes an
          expired token from a malformed one from an already-used one. */}
      <p className="mt-3 text-sm text-stone">{message}</p>

      <p className="mt-3 text-sm text-stone">
        Verification links work once. If you have already used this one, your account is active and
        you can just sign in.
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
