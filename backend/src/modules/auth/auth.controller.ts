import { Request, Response } from 'express';
import { validateRegisterPayload, validateLoginPayload, validateForgotPasswordPayload, validateResetPasswordPayload } from '../../validators/auth.validators';
import * as authService from './auth.service';

function getErrorMessage(err: unknown, defaultMessage: string): string {
  if (err instanceof Error) {
    return err.message;
  }
  return defaultMessage;
}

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
    res.status(401).json({ error: getErrorMessage(err, 'Login failed') });
  }
}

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
