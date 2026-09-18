/** Auth endpoints. These are the only ones that work without a token. */

import { api } from './client';
import type {
  ConfirmPasswordResetPayload,
  LoginPayload,
  LoginResponse,
  MessageResponse,
  RegisterPayload,
  RegisterResponse,
} from '@/types/ui.types';

/**
 * Creates the account and sends the verification email.
 * Throws ApiError with `fieldErrors` populated when validation fails.
 */
export function register(payload: RegisterPayload): Promise<RegisterResponse> {
  return api.post<RegisterResponse>('/api/auth/register', payload);
}

/**
 * Confirms the address from the emailed link.
 * The link points at the frontend route /verify-email?token=..., which reads the
 * token from the query string and calls this.
 */
export function verifyEmail(token: string): Promise<MessageResponse> {
  return api.get<MessageResponse>('/api/auth/verify-email', { token });
}

/**
 * `username` accepts a username or an email - the backend matches on either.
 * Throws 401 "Please verify your email address before logging in" when the
 * account exists but has not been verified.
 */
export function login(payload: LoginPayload): Promise<LoginResponse> {
  return api.post<LoginResponse>('/api/auth/login', payload);
}

/**
 * Always resolves with the same message whether or not the account exists -
 * the backend deliberately does not reveal which, so the UI must not either.
 */
export function requestPasswordReset(email: string): Promise<MessageResponse> {
  return api.post<MessageResponse>('/api/auth/request-password-reset', { email });
}

/** Token comes from the emailed link at /reset-password?token=... */
export function confirmPasswordReset(payload: ConfirmPasswordResetPayload): Promise<MessageResponse> {
  return api.post<MessageResponse>('/api/auth/confirm-password-reset', payload);
}
