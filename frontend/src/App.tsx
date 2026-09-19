/**
 * Routing and the provider stack.
 *
 * Order matters and is not arbitrary:
 *   ErrorBoundary   catches render crashes from everything below it
 *   BrowserRouter   the guards below need to read and change the URL
 *   AuthProvider    the socket only opens once we know who the user is
 *   SocketProvider  above the routes, so the connection survives navigation
 */

import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { SocketProvider } from '@/context/SocketContext';
import { NotificationsProvider } from '@/context/NotificationsContext';
import { AppShell } from '@/components/AppShell';
import { AnonymousOnlyRoute, ProtectedRoute } from '@/components/ProtectedRoute';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import LoginPage from '@/pages/LoginPage';
import RegisterPage from '@/pages/RegisterPage';
import VerifyEmailPage from '@/pages/VerifyEmailPage';
import ForgotPasswordPage from '@/pages/ForgotPasswordPage';
import ResetPasswordPage from '@/pages/ResetPasswordPage';
import ProfileSetupPage from '@/pages/ProfileSetupPage';
import BrowsePage from '@/pages/BrowsePage';
import UserProfilePage from '@/pages/UserProfilePage';
import ChatPage from '@/pages/ChatPage';
import SearchPage from '@/pages/SearchPage';
import MyProfilePage from '@/pages/MyProfilePage';
import NotFoundPage from '@/pages/NotFoundPage';
import AuthSuccessPage from '@/pages/AuthSuccessPage';

/** Every route change starts at the top; the browser would otherwise keep the previous scroll. */
function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

/**
 * Remounted per profile. The arrows change only the URL param, so without a key
 * the page keeps its per-profile state - a like just sent, its notice, the block
 * flag - and shows it on the next person.
 */
function UserProfileRoute() {
  const { userId } = useParams<{ userId: string }>();
  return <UserProfilePage key={userId} />;
}

/** Wraps a protected page in the header/main/footer shell. */
function Shell({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}

/**
 * The 404 is reachable signed in or signed out. Showing the full navigation and a
 * "Log out" button to someone who was never logged in makes no sense, so the
 * shell only wraps it when there is actually a session.
 */
function NotFoundRoute() {
  const { isAuthenticated } = useAuth();
  if (isAuthenticated) {
    return (
      <Shell>
        <NotFoundPage />
      </Shell>
    );
  }
  return (
    <div className="mx-auto w-full max-w-6xl px-4">
      <NotFoundPage />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      {/* Opting into the v7 behaviours now silences two console warnings and
          avoids a behaviour change when react-router is upgraded. */}
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ScrollToTop />
        <AuthProvider>
          <SocketProvider>
            <NotificationsProvider>
            <Routes>
              {/* Signed out only. A logged-in user landing here is sent to Browse. */}
              <Route element={<AnonymousOnlyRoute />}>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              </Route>

              {/* Reached from an emailed link, so they must work signed in or out. */}
              <Route path="/verify-email" element={<VerifyEmailPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />

              {/* Signed in, but the profile is allowed to be incomplete here -
                  otherwise the setup page would redirect to itself forever. */}
              <Route element={<ProtectedRoute requireCompleteProfile={false} />}>
                <Route
                  path="/profile/setup"
                  element={
                    <Shell>
                      <ProfileSetupPage />
                    </Shell>
                  }
                />
              </Route>

              {/* Signed in with a complete profile. */}
              <Route element={<ProtectedRoute />}>
                <Route
                  path="/browse"
                  element={
                    <Shell>
                      <BrowsePage />
                    </Shell>
                  }
                />
                <Route
                  path="/search"
                  element={
                    <Shell>
                      <SearchPage />
                    </Shell>
                  }
                />
                <Route
                  path="/chat"
                  element={
                    <Shell>
                      <ChatPage />
                    </Shell>
                  }
                />
                <Route
                  path="/chat/:userId"
                  element={
                    <Shell>
                      <ChatPage />
                    </Shell>
                  }
                />
                <Route
                  path="/users/:userId"
                  element={
                    <Shell>
                      <UserProfileRoute />
                    </Shell>
                  }
                />
                <Route
                  path="/profile"
                  element={
                    <Shell>
                      <MyProfilePage />
                    </Shell>
                  }
                />
              </Route>
              <Route element={<AnonymousOnlyRoute />}>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/auth/success" element={<AuthSuccessPage />} />
              </Route>

              <Route path="/" element={<Navigate to="/browse" replace />} />
              <Route path="*" element={<NotFoundRoute />} />
            </Routes>
            </NotificationsProvider>
          </SocketProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
