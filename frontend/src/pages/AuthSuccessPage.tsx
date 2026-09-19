/**
 * Where the 42 sign-in lands, with the session token the backend just issued.
 *
 * The token is read from the fragment first and the query string second. A
 * fragment is never sent to any server, so it cannot end up in a log; the query
 * string is kept as a fallback for as long as the backend still uses it.
 */

import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { setToken } from '@/api/token';
import { ChasenMark } from '@/components/AuthLayout';

function readToken(): string | null {
  const fromHash = new URLSearchParams(window.location.hash.slice(1)).get('token');
  const fromQuery = new URLSearchParams(window.location.search).get('token');
  const token = (fromHash ?? fromQuery)?.trim();
  return token ? token : null;
}

export default function AuthSuccessPage() {
  const navigate = useNavigate();

  useEffect(() => {
    const token = readToken();

    if (!token) {
      const reason = '42 sent you back without a session token, so nobody is signed in. Try again.';
      navigate(`/login?error=${encodeURIComponent(reason)}`, { replace: true });
      return;
    }

    setToken(token);
    // A full load lets the session start from the stored token like any refresh,
    // and replace() keeps the URL carrying the token out of the history.
    window.location.replace('/browse');
  }, [navigate]);

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-6 bg-paper px-4 text-center">
      <ChasenMark className="h-20 w-20 text-matcha-deep motion-safe:animate-pulse" />
      <p role="status" className="text-sm text-stone">
        Signing you in with your 42 account…
      </p>
    </div>
  );
}
