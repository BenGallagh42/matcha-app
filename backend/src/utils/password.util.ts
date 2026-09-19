import bcrypt from 'bcrypt';
import { FORBIDDEN_PASSWORDS } from './forbiddenPasswords';

const SALT_ROUNDS = 10;

export interface PasswordValidationResult {
  isValid: boolean;
  error?: string;
}

export function validatePasswordPolicy(password: string): PasswordValidationResult {
  if (!password || password.length < 8) {
    return { isValid: false, error: 'Password must be at least 8 characters long' };
  }

  // 72 bytes is bcrypt's own ceiling: it silently ignores everything past it, so
  // a 100-character policy would accept two different passwords that hash the
  // same. Refusing above the ceiling keeps the stored hash honest.
  if (Buffer.byteLength(password, 'utf8') > 72) {
    return { isValid: false, error: 'Password cannot exceed 72 characters' };
  }

  // normalises password to check against the forbidden list
  // converts to lowercase, translates symbols and strips numbers and special chars
  const normalized = password
    .toLowerCase()
    .replace(/[^a-z]/g, '');

  if (FORBIDDEN_PASSWORDS.has(normalized) || FORBIDDEN_PASSWORDS.has(password.toLowerCase())) {
    return { isValid: false, error: 'Password is too common or weak' };
  }

  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasDigit = /[0-9]/.test(password);
  const hasSpecial = /[@$!%*?&#^()_+\-=\[\]{}|;:',.<>~`]/.test(password);

  if (!hasUpper || !hasLower || !hasDigit || !hasSpecial) {
    return {
      isValid: false,
      error: 'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character',
    };
  }

  return { isValid: true };
}

export const validatePasswordComplexity = validatePasswordPolicy;

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, SALT_ROUNDS);
}

export async function comparePassword(plainText: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plainText, hash);
}

export const verifyPassword = comparePassword;
