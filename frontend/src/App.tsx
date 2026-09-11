/**
 * Temporary harness for step 3.
 *
 * This is NOT the final app — the router, header/main/footer shell and real pages
 * arrive in step 5. Its job right now is to actually exercise AuthContext and the
 * API layer against a live backend, and to prove errors surface with detail.
 */

import { useState } from 'react';
import type { FormEvent } from 'react';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { SocketProvider, useSocket } from '@/context/SocketContext';
import { ApiError } from '@/api/client';

/** Renders any thrown value as a specific message, never a generic one. */
function describeError(err: unknown): { message: string; detail: string | null } {
  if (err instanceof ApiError) {
    return { message: err.message, detail: err.verbose };
  }
  if (err instanceof Error) {
    return { message: err.message, detail: `${err.name}: ${err.message}` };
  }
  return {
    message: 'An unexpected value was thrown that was not an Error.',
    detail: String(err),
  };
}

function ErrorPanel({ error }: { error: unknown }) {
  const { message, detail } = describeError(error);
  return (
    <div role="alert" className="rounded-md border border-red-300 bg-red-50 p-4 text-sm">
      <p className="font-medium text-red-900">{message}</p>
      {detail && detail !== message && (
        <p className="mt-2 font-mono text-xs break-all text-red-700">{detail}</p>
      )}
    </div>
  );
}

function LoginForm() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login({ username, password });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="username" className="block text-sm font-medium text-neutral-700">
          Username or email
        </label>
        <input
          id="username"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          autoComplete="username"
          className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
        />
      </div>

      <div>
        <label htmlFor="password" className="block text-sm font-medium text-neutral-700">
          Password
        </label>
        <input
          id="password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
          className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
        />
      </div>

      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {busy ? 'Signing in…' : 'Sign in'}
      </button>

      {error != null && <ErrorPanel error={error} />}
    </form>
  );
}

function AuthPanel() {
  const { status, user, isProfileComplete, logout } = useAuth();

  if (status === 'loading') {
    return <p className="text-sm text-neutral-500">Checking your session…</p>;
  }

  if (status === 'anonymous') {
    return <LoginForm />;
  }

  return (
    <div className="space-y-4">
      <dl className="space-y-1 text-sm">
        <div className="flex gap-2">
          <dt className="text-neutral-500">Signed in as</dt>
          <dd className="font-medium">{user?.username}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-neutral-500">Name</dt>
          <dd>
            {user?.firstName} {user?.lastName}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-neutral-500">Fame</dt>
          <dd>{user?.fameRating}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-neutral-500">Age</dt>
          <dd>{user?.age ?? 'not set'}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-neutral-500">Profile complete</dt>
          <dd>{isProfileComplete ? 'yes' : 'no — setup required'}</dd>
        </div>
      </dl>

      <SocketPanel />

      <button
        type="button"
        onClick={logout}
        className="rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium"
      >
        Log out
      </button>
    </div>
  );
}

/** Shows the live connection state so step 4 can be verified by eye. */
function SocketPanel() {
  const { status, error, onlineUserIds } = useSocket();

  const tone =
    status === 'open'
      ? 'border-green-300 bg-green-50 text-green-900'
      : status === 'reconnecting' || status === 'connecting'
        ? 'border-amber-300 bg-amber-50 text-amber-900'
        : 'border-neutral-300 bg-neutral-50 text-neutral-700';

  return (
    <div className={`rounded-md border p-3 text-sm ${tone}`}>
      <p>
        Live connection: <span className="font-medium">{status}</span>
      </p>
      <p className="mt-1 text-xs">{onlineUserIds.size} user(s) seen online</p>
      {error && <p className="mt-2 font-mono text-xs break-all">{error}</p>}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <SocketProvider>
        <div className="mx-auto max-w-md p-8">
          <h1 className="mb-6 text-2xl font-semibold">Matcha</h1>
          <AuthPanel />
        </div>
      </SocketProvider>
    </AuthProvider>
  );
}
