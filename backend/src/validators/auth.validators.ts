// strict sanitization and validation for
// - /register
// - /login
// - /forgot-password
// - /reset-password
// email format, username regex and clean name checks

import { validatePasswordPolicy } from '../utils/password.util';

export interface ValidationResult {
  isValid: boolean;
  errors: Record<string, string>;
}

export interface RegisterPayloadInput {
  username?: unknown;
  email?: unknown;
  firstName?: unknown;
  lastName?: unknown;
  password?: unknown;
}

export interface LoginPayloadInput {
  username?: unknown;
  password?: unknown;
}

// Basic HTML escaping to prevent XSS attacks.
export function sanitizeString(str: unknown): string {
  if (typeof str !== 'string') {
    return '';
  }
  return str
    .trim()
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

// Validates user registration payload
export function validateRegisterPayload(payload: RegisterPayloadInput): ValidationResult {
  const errors: Record<string, string> = {};

  const username = sanitizeString(payload.username);
  const email = sanitizeString(payload.email);
  const firstName = sanitizeString(payload.firstName);
  const lastName = sanitizeString(payload.lastName);

  let password = '';
  if (typeof payload.password === 'string') {
    password = payload.password;
  }

  // Username validation: 3-30 chars, alphanumeric + underscores
  if (!username) {
    errors.username = 'Username is required';
  } else if (!/^[a-zA-Z0-9_]{3,30}$/.test(username)) {
    errors.username = 'Username must be 3-30 characters long and contain only letters, numbers, and underscores';
  }

  // Email validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!email) {
    errors.email = 'Email is required';
  } else if (!emailRegex.test(email) || email.length > 255) {
    errors.email = 'Please provide a valid email address';
  }

  // First & Last Name
  if (!firstName || firstName.length < 1 || firstName.length > 50) {
    errors.firstName = 'First name must be between 1 and 50 characters';
  }

  if (!lastName || lastName.length < 1 || lastName.length > 50) {
    errors.lastName = 'Last name must be between 1 and 50 characters';
  }

  // Password policy check
  const passwordCheck = validatePasswordPolicy(password);
  if (!passwordCheck.isValid) {
    let fallbackError = 'Invalid password';
    if (passwordCheck.error) {
      fallbackError = passwordCheck.error;
    }
    errors.password = fallbackError;
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

// Validates login payload
export function validateLoginPayload(payload: LoginPayloadInput): ValidationResult {
  const errors: Record<string, string> = {};

  const username = sanitizeString(payload.username);

  let password = '';
  if (typeof payload.password === 'string') {
    password = payload.password;
  }

  if (!username) {
    errors.username = 'Username or email is required';
  }

  if (!password) {
    errors.password = 'Password is required';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}
