/**
 * Where the JWT lives.
 *
 * Kept in its own module so that client.ts (which needs to read the token to set
 * the Authorization header) and AuthContext (which needs to write it on login)
 * can both use it without importing each other and creating a cycle.
 *
 * localStorage is readable by any script on the origin, so a successful XSS could
 * steal the token. The real defence is not shipping an XSS: React escapes
 * everything it renders and we never use dangerouslySetInnerHTML. The alternative,
 * an httpOnly cookie, is not available to us - the backend returns the JWT in the
 * login response body rather than setting a cookie.
 */

const TOKEN_KEY = 'matcha.token';

/** Reads the stored JWT, or null. Safe in private mode / disabled storage. */
export function getToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string): void {
  try {
    window.localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Storage unavailable (private mode, blocked cookies). The session still works
    // in-memory for this tab; it just won't survive a reload.
  }
}

export function clearToken(): void {
  try {
    window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Nothing to do - see setToken.
  }
}
