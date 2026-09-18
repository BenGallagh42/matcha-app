/**
 * Client-side mirror of the backend's validation rules.
 *
 * This is a convenience, not a security boundary — the server validates
 * everything again, and it is the server's answer that decides. The point is to
 * tell someone their username is too short before they wait on a round trip.
 *
 * Kept deliberately in sync with backend/src/validators/auth.validators.ts and
 * backend/src/utils/password.util.ts. If those change, change these.
 */

/** Same expression the backend uses. */
const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,30}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SPECIAL_CHARACTER_PATTERN = /[@$!%*?&#^()_+\-=[\]{}|;:',.<>~`]/;

export function validateUsername(value: string): string | null {
  const username = value.trim();
  if (!username) return 'Enter a username.';
  if (!USERNAME_PATTERN.test(username)) {
    return 'Use 3 to 30 characters: letters, numbers and underscores only.';
  }
  return null;
}

export function validateEmail(value: string): string | null {
  const email = value.trim();
  if (!email) return 'Enter your email address.';
  if (email.length > 255) return 'That email address is too long (255 characters maximum).';
  if (!EMAIL_PATTERN.test(email)) return 'That does not look like an email address.';
  return null;
}

export function validateName(value: string, field: 'First name' | 'Last name'): string | null {
  const name = value.trim();
  if (!name) return `Enter your ${field.toLowerCase()}.`;
  if (name.length > 50) return `${field} cannot be longer than 50 characters.`;
  return null;
}

/** The individual password rules, so the form can show which ones are met as you type. */
export interface PasswordRule {
  id: string;
  label: string;
  isMet: (password: string) => boolean;
}

export const PASSWORD_RULES: PasswordRule[] = [
  { id: 'length', label: 'At least 8 characters', isMet: (p) => p.length >= 8 },
  { id: 'lower', label: 'A lowercase letter', isMet: (p) => /[a-z]/.test(p) },
  { id: 'upper', label: 'An uppercase letter', isMet: (p) => /[A-Z]/.test(p) },
  { id: 'digit', label: 'A number', isMet: (p) => /[0-9]/.test(p) },
  {
    id: 'special',
    label: 'A symbol, such as ! ? # or &',
    isMet: (p) => SPECIAL_CHARACTER_PATTERN.test(p),
  },
];

export function validatePassword(value: string): string | null {
  if (!value) return 'Choose a password.';
  if (new TextEncoder().encode(value).length > 72)
    return 'That password is too long (72 characters maximum).';

  const unmet = PASSWORD_RULES.filter((rule) => !rule.isMet(value));
  if (unmet.length > 0) {
    return `Still needed: ${unmet.map((rule) => rule.label.toLowerCase()).join(', ')}.`;
  }

  // The server additionally refuses roughly a thousand common passwords. That
  // list is not worth shipping to the browser, so the server's rejection is the
  // one the user sees for that case.
  return null;
}

/** Ids come from the address bar; anything outside int4 makes the server answer 500. */
export function isValidUserId(value: number | null): value is number {
  return value !== null && Number.isInteger(value) && value >= 1 && value <= 2147483647;
}
