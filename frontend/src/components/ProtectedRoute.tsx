/**
 * Route guards.
 *
 * Three questions, in order:
 *   1. Do we know who this is yet?     -> wait, don't guess
 *   2. Are they logged in?             -> if not, to /login
 *   3. Is their profile usable?        -> if not, to /profile/setup
 *
 * Step 3 matters because the backend refuses to serve candidates until gender,
 * orientation, biography, coordinates and an avatar all exist. Sending someone to
 * the browse page without it produces a 400 they cannot act on.
 */

import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';

function SessionCheck() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center px-4">
      <p className="text-sm text-stone">Checking your session…</p>
    </div>
  );
}

/** Wraps everything that requires a logged-in user with a complete profile. */
export function ProtectedRoute({ requireCompleteProfile = true }: { requireCompleteProfile?: boolean }) {
  const { status, isProfileComplete } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <SessionCheck />;

  if (status === 'anonymous') {
    // `state` remembers where they were headed so login can send them back
    // instead of dumping everyone on the same landing page.
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (requireCompleteProfile && !isProfileComplete) {
    return <Navigate to="/profile/setup" replace />;
  }

  return <Outlet />;
}

/**
 * For login, register and password pages: someone already signed in has no
 * reason to see them, and leaving them reachable lets a logged-in user
 * accidentally log in as somebody else.
 */
export function AnonymousOnlyRoute() {
  const { status } = useAuth();

  if (status === 'loading') return <SessionCheck />;
  if (status === 'authenticated') return <Navigate to="/browse" replace />;

  return <Outlet />;
}
