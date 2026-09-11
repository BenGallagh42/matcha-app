/**
 * Routing and the provider stack.
 *
 * Order matters and is not arbitrary:
 *   ErrorBoundary   catches render crashes from everything below it
 *   BrowserRouter   the guards below need to read and change the URL
 *   AuthProvider    the socket only opens once we know who the user is
 *   SocketProvider  above the routes, so the connection survives navigation
 */

import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { SocketProvider } from '@/context/SocketContext';
import { AppShell } from '@/components/AppShell';
import { AnonymousOnlyRoute, ProtectedRoute } from '@/components/ProtectedRoute';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import LoginPage from '@/pages/LoginPage';
import NotFoundPage from '@/pages/NotFoundPage';
import PlaceholderPage from '@/pages/PlaceholderPage';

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
        <AuthProvider>
          <SocketProvider>
            <Routes>
              {/* Signed out only. A logged-in user landing here is sent to Browse. */}
              <Route element={<AnonymousOnlyRoute />}>
                <Route path="/login" element={<LoginPage />} />
                <Route
                  path="/register"
                  element={
                    <PlaceholderPage
                      title="Create your account"
                      summary="Email, username, name and a password strong enough to pass the backend's dictionary check."
                    />
                  }
                />
                <Route
                  path="/forgot-password"
                  element={
                    <PlaceholderPage
                      title="Reset your password"
                      summary="Enter your email and we send a reset link that stays valid for one hour."
                    />
                  }
                />
              </Route>

              {/* Reached from an emailed link, so they must work signed in or out. */}
              <Route
                path="/verify-email"
                element={
                  <PlaceholderPage
                    title="Verify your email"
                    summary="Confirms the address from the link we sent you, then lets you sign in."
                  />
                }
              />
              <Route
                path="/reset-password"
                element={
                  <PlaceholderPage
                    title="Choose a new password"
                    summary="Sets a new password using the token from your reset email."
                  />
                }
              />

              {/* Signed in, but the profile is allowed to be incomplete here —
                  otherwise the setup page would redirect to itself forever. */}
              <Route element={<ProtectedRoute requireCompleteProfile={false} />}>
                <Route
                  path="/profile/setup"
                  element={
                    <Shell>
                      <PlaceholderPage
                        title="Finish your profile"
                        summary="Gender, who you are looking for, a biography, your interests, your location and at least one photo. Browsing stays locked until this is done."
                      />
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
                      <PlaceholderPage
                        title="Browse"
                        summary="Suggested profiles, matched on orientation, distance, shared interests and fame rating."
                      />
                    </Shell>
                  }
                />
                <Route
                  path="/search"
                  element={
                    <Shell>
                      <PlaceholderPage
                        title="Search"
                        summary="Filter by age, fame rating, distance and interest tags."
                      />
                    </Shell>
                  }
                />
                <Route
                  path="/chat"
                  element={
                    <Shell>
                      <PlaceholderPage
                        title="Messages"
                        summary="Your matches, with the latest message and anything unread."
                      />
                    </Shell>
                  }
                />
                <Route
                  path="/chat/:userId"
                  element={
                    <Shell>
                      <PlaceholderPage
                        title="Conversation"
                        summary="Messages with one match, delivered live over the socket."
                      />
                    </Shell>
                  }
                />
                <Route
                  path="/users/:userId"
                  element={
                    <Shell>
                      <PlaceholderPage
                        title="Profile"
                        summary="Someone else's profile. Opening it records a visit and lets you like, block or report them."
                      />
                    </Shell>
                  }
                />
                <Route
                  path="/profile"
                  element={
                    <Shell>
                      <PlaceholderPage
                        title="Your profile"
                        summary="Your details, photos, fame rating, and who has viewed or liked you."
                      />
                    </Shell>
                  }
                />
                <Route
                  path="/notifications"
                  element={
                    <Shell>
                      <PlaceholderPage
                        title="Notifications"
                        summary="Likes, matches, profile visits and messages."
                      />
                    </Shell>
                  }
                />
              </Route>

              <Route path="/" element={<Navigate to="/browse" replace />} />
              <Route path="*" element={<NotFoundRoute />} />
            </Routes>
          </SocketProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
