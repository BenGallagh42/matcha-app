/**
 * Who is logged in, available from anywhere in the app.
 *
 * Without this, every page would have to fetch the current user itself and they
 * would all disagree with each other. React's Context is the shared noticeboard:
 * one component writes to it, every component below can read it.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import * as authApi from '@/api/auth.api';
import * as profilesApi from '@/api/profiles.api';
import { ApiError, setUnauthorizedHandler } from '@/api/client';
import { clearToken, getToken, markSessionEnded, setToken } from '@/api/token';
import type { LoginPayload, OwnProfile, RegisterPayload } from '@/types/ui.types';

/**
 * 'loading' matters: on a page refresh we hold a token but don't yet know if it's
 * still valid. Without this third state the app would flash the login page for a
 * moment before deciding the user was logged in after all.
 */
export type AuthStatus = 'loading' | 'authenticated' | 'anonymous';

interface AuthContextValue {
  status: AuthStatus;
  user: OwnProfile | null;
  isAuthenticated: boolean;
  /** False until the profile has everything the backend needs to allow browsing. */
  isProfileComplete: boolean;
  login: (payload: LoginPayload) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: () => void;
  /** Re-fetches the profile - call after editing it so the header updates. */
  refreshUser: () => Promise<void>;
}

/**
 * Mirrors backend isProfileComplete() in browsing.service.ts exactly. If the two
 * disagree, the user gets sent to the browse page and receives a 400 they can do
 * nothing about.
 *
 * Note birthdate is NOT part of it - the backend doesn't require it either, even
 * though age filtering needs it.
 */
export function isProfileComplete(profile: OwnProfile | null): boolean {
  if (!profile) return false;
  if (!profile.gender || !profile.sexualPreference || !profile.biography) return false;
  if (profile.latitude === null || profile.longitude === null) return false;
  return profile.pictures.some((picture) => picture.isProfilePicture);
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  // Start in 'loading' only if there's a token worth checking. With no token we
  // already know the answer, so we skip straight to 'anonymous' and never flash.
  const [status, setStatus] = useState<AuthStatus>(() => (getToken() ? 'loading' : 'anonymous'));
  const [user, setUser] = useState<OwnProfile | null>(null);

  const logout = useCallback(() => {
    clearToken();
    setUser(null);
    setStatus('anonymous');
  }, []);

  // Let the API layer log us out when the server rejects our token mid-session.
  // Unlike the Log out button, this was not the user's choice, so the login page
  // is told to explain it.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      markSessionEnded();
      logout();
    });
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  // On first mount, turn a stored token into an actual user.
  useEffect(() => {
    if (!getToken()) return;

    const controller = new AbortController();

    profilesApi
      .getMyProfile(controller.signal)
      .then((profile) => {
        if (profile) {
          setUser(profile);
          setStatus('authenticated');
        } else {
          // 200 with an empty body: the user row is gone.
          clearToken();
          setStatus('anonymous');
        }
      })
      .catch((err: unknown) => {
        // Cleanup abort, not a failure - React 18 StrictMode runs this effect
        // twice in development and aborts the first run.
        if (err instanceof DOMException && err.name === 'AbortError') return;

        // Only throw the token away if the server actually rejected it. A network
        // error means the backend is down, and discarding a valid token over a
        // temporary outage would log the user out for no reason.
        if (err instanceof ApiError && err.isUnauthorized) {
          clearToken();
          markSessionEnded();
        }
        setUser(null);
        setStatus('anonymous');
      });

    return () => controller.abort();
  }, []);

  const login = useCallback(async (payload: LoginPayload) => {
    // Errors propagate on purpose: the login form catches them to show the
    // message, including the backend's "verify your email address first".
    const response = await authApi.login(payload);
    setToken(response.token);

    try {
      const profile = await profilesApi.getMyProfile();
      setUser(profile);
      setStatus('authenticated');
    } catch (err) {
      // Authenticated but the profile fetch failed - don't leave a half-open
      // session behind.
      clearToken();
      setUser(null);
      setStatus('anonymous');
      throw err;
    }
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    // Deliberately does NOT log the user in: the backend refuses login until the
    // email is verified, so the UI sends them to check their inbox instead.
    await authApi.register(payload);
  }, []);

  const refreshUser = useCallback(async () => {
    if (!getToken()) return;
    const profile = await profilesApi.getMyProfile();
    setUser(profile);
  }, []);

  // useMemo keeps this object identical between renders. Without it, a brand new
  // object every render would re-render every component reading the context.
  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      isAuthenticated: status === 'authenticated',
      isProfileComplete: isProfileComplete(user),
      login,
      register,
      logout,
      refreshUser,
    }),
    [status, user, login, register, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/**
 * How pages read the auth state: `const { user, logout } = useAuth()`.
 *
 * Throws if used outside the provider, which turns an invisible "user is always
 * null" bug into a loud, obvious error at the exact spot.
 */
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside an <AuthProvider>');
  }
  return context;
}
