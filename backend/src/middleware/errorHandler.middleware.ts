import { Request, Response, NextFunction } from 'express';
import { AppError } from '../utils/errors';
import multer from 'multer';

// defines error JSON response
interface ErrorResponse {
  error: string;
  code?: string;
}

const DOMAIN_ERROR_STATUS: Record<string, number> = {
  'Profile incomplete': 403,
  'Profile not found': 404,
  'Profile unavailable': 403,
  'Biography must not exceed': 400,
  'Chat restricted': 403,
  'You cannot like your own profile': 400,
  'You cannot unlike yourself': 400,
  'You cannot report yourself': 400,
  'You have already reported this user': 409,
  'You cannot block yourself': 400,
  'You cannot unblock yourself': 400,
  'Cannot perform this action due to an active block': 403,
  'You must upload a profile picture before liking users': 403,
  'Maximum limit of 5 pictures reached': 400,
  'Picture not found or unauthorized': 404,
  'Invalid birthdate format': 400,
  'You must be at least 18 years old': 400,
  'Please provide a valid email address': 400,
  'Email address is already in use by another account': 409,
  'User not found': 404,
  'Invalid user ID': 400,
};

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  // Handle custom AppErrors
  if (err instanceof AppError) {
    const responsePayload: ErrorResponse = {
      error: err.message
    };

    if (err.code) {
      responsePayload.code = err.code;
    }

    res.status(err.status).json(responsePayload);
    return;
  }

  // Handle known domain errors using the status map
  if (err instanceof Error) {
    for (const [prefix, status] of Object.entries(DOMAIN_ERROR_STATUS)) {
      if (err.message.startsWith(prefix)) {
        res.status(status).json({ error: err.message });
        return;
      }
    }
  }

  const e = err as { code?: string; status?: number };

  // Handle static missing files or explicit 404 errors safely
  if (e?.code === 'ENOENT' || e?.status === 404) {
    res.status(404).json({ error: 'File or resource not found' });
    return;
  }
  // Handle multer / file upload errors
  if (err instanceof multer.MulterError || (err instanceof Error && err.message.includes('Invalid file type'))) {
    res.status(400).json({ error: err.message });
    return;
  }

  // Handle PostgreSQL foreign key/unique constraint errors safely
  if (e?.code === '23503') {
    res.status(404).json({ error: 'The requested user or resource does not exist.' });
    return;
  }

  if (e?.code === '23505') {
    res.status(409).json({ error: 'This resource already exists.' });
    return;
  }

  // Handle unexpected internal errors safely
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
}
