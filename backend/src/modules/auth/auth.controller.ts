import { Request, Response } from 'express';
import crypto from 'crypto';
import { validateRegisterPayload, validateLoginPayload, validateForgotPasswordPayload, validateResetPasswordPayload } from '../../validators/auth.validators';
import * as authService from './auth.service';
import { env } from '../../config/env';

// extracts an error message string from an unknown caught error
function getErrorMessage(err: unknown, defaultMessage: string): string {
  if (err instanceof Error) {
    return err.message;
  }
  return defaultMessage;
}

// validates registration payload, creates the user account, and returns success response
export async function handleRegister(req: Request, res: Response): Promise<void> {
  try {
    const validation = validateRegisterPayload(req.body);
    if (!validation.isValid) {
      res.status(400).json({ errors: validation.errors });
      return;
    }

    const user = await authService.registerUser(req.body);
    res.status(201).json({
      message: 'Registration successful!',
      user,
    });
  } catch (err: unknown) {
    res.status(400).json({ error: getErrorMessage(err, 'Registration failed') });
  }
}

// verifies a user's email address using the token provided in query parameters
export async function handleVerifyEmail(req: Request, res: Response): Promise<void> {
  try {
    const token = req.query.token as string;
    if (!token) {
      res.status(400).json({ error: 'Verification token is required' });
      return;
    }

    await authService.verifyEmailToken(token);
    res.json({ message: 'Email verified successfully!' });
  } catch (err: unknown) {
    res.status(400).json({ error: getErrorMessage(err, 'Email verification failed') });
  }
}

// validates login credentials, authenticates the user, and returns a session JWT
export async function handleLogin(req: Request, res: Response): Promise<void> {
  try {
    const validation = validateLoginPayload(req.body);
    if (!validation.isValid) {
      res.status(400).json({ errors: validation.errors });
      return;
    }

    const result = await authService.authenticateUser(req.body);
    res.json(result);
  } catch (err: unknown) {
    const statusCode = (err as any).statusCode || 401;
    const responseBody: any = { error: getErrorMessage(err, 'Login failed') };
    if ((err as any).code) {
      responseBody.code = (err as any).code;
    }
    res.status(statusCode).json(responseBody);
  }
}

// validates email payload and triggers a password reset email if the account exists
export async function handleRequestPasswordReset(req: Request, res: Response): Promise<void> {
  try {
    const validation = validateForgotPasswordPayload(req.body);
    if (!validation.isValid) {
      res.status(400).json({ errors: validation.errors });
      return;
    }

    const { email } = req.body;
    await authService.requestPasswordReset(email);
    res.json({ message: 'If an account exists with that email, a reset link has been sent.' });
  } catch (err: unknown) {
    res.status(500).json({ error: 'Failed to process request' });
  }
}

// validates the new password and reset token to update the user's password
export async function handleConfirmPasswordReset(req: Request, res: Response): Promise<void> {
  try {
    const validation = validateResetPasswordPayload(req.body);
    if (!validation.isValid) {
      res.status(400).json({ errors: validation.errors });
      return;
    }

    const { token, newPassword } = req.body;
    await authService.confirmPasswordReset(token, newPassword);
    res.json({ message: 'Password reset successfully. You can now log in.' });
  } catch (err: unknown) {
    res.status(400).json({ error: getErrorMessage(err, 'Invalid or expired token') });
  }
}

// validates that required 42 OAuth environment variables are configured on the server
function checkOAuthConfiguration(res: Response, clientBase: string): boolean {
  const isConfigured = Boolean(
    env.FORTYTWO_CLIENT_ID &&
    env.FORTYTWO_CLIENT_SECRET &&
    env.FORTYTWO_CALLBACK_URL
  );

  if (!isConfigured) {
    res.redirect(`${clientBase}/login?error=${encodeURIComponent('42 authentication is not configured on this server')}`);
    return false;
  }
  return true;
}

// handles incoming error parameters from the 42 OAuth redirect flow
function handleOAuthErrorParam(req: Request, res: Response, clientBase: string): boolean {
  const errorParam = req.query.error as string;
  if (errorParam) {
    res.clearCookie('oauth_state');
    res.redirect(`${clientBase}/login?error=${encodeURIComponent(errorParam)}`);
    return true;
  }
  return false;
}

// validates the cryptographic state cookie against query parameters to prevent CSRF
function checkOAuthState(req: Request, res: Response, clientBase: string): boolean {
  const queryState = req.query.state as string;
  const cookieState = req.cookies?.oauth_state;
  res.clearCookie('oauth_state');

  if (!queryState || !cookieState || queryState !== cookieState) {
    res.redirect(`${clientBase}/login?error=${encodeURIComponent('Invalid OAuth state (CSRF verification failed)')}`);
    return false;
  }
  return true;
}

// exchanges the 42 authorization code and redirects the browser with the JWT fragment token
async function handleOAuthAuthenticationFlow(req: Request, res: Response, clientBase: string): Promise<void> {
  const code = req.query.code as string;
  if (!code) {
    res.redirect(`${clientBase}/login?error=${encodeURIComponent('Authorization code is required')}`);
    return;
  }

  const result = await authService.authenticateWith42(code);

  // send JWT via URL fragment (#token=) to keep it out of browser history and server logs
  res.redirect(`${clientBase}/auth/success#token=${result.token}`);
}

// generates a CSRF state cookie and redirects the user to the 42 Intra authorization page
export async function redirectTo42(req: Request, res: Response): Promise<void> {
  const clientBase = env.FRONTEND_URL;

  if (!checkOAuthConfiguration(res, clientBase)) {
    return;
  }

  const clientId = env.FORTYTWO_CLIENT_ID!;
  const callbackUrl = env.FORTYTWO_CALLBACK_URL!;

  // generate cryptographic state for CSRF protection
  const state = crypto.randomBytes(16).toString('hex');
  res.cookie('oauth_state', state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 10 * 60 * 1000, // 10 minutes
  });

  const redirectUri = encodeURIComponent(callbackUrl);
  const authUrl = `https://api.intra.42.fr/oauth/authorize?client_id=${clientId}&redirect_uri=${redirectUri}&response_type=code&state=${state}`;
  res.redirect(authUrl);
}

// processes the 42 OAuth callback, validates state, and completes authentication
export async function handle42Callback(req: Request, res: Response): Promise<void> {
  const clientBase = env.FRONTEND_URL;

  if (!checkOAuthConfiguration(res, clientBase)) {
    return;
  }

  if (handleOAuthErrorParam(req, res, clientBase)) {
    return;
  }

  if (!checkOAuthState(req, res, clientBase)) {
    return;
  }

  try {
    await handleOAuthAuthenticationFlow(req, res, clientBase);
  } catch (err: unknown) {
    res.redirect(`${clientBase}/login?error=${encodeURIComponent(getErrorMessage(err, '42 authentication failed'))}`);
  }
}
