import { Request, Response, NextFunction } from 'express';
import multer from 'multer';

export function errorHandler(
  err: any,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  // Handle file upload and multer validation errors
  if (err instanceof multer.MulterError || (err.message && err.message.includes('Invalid file type'))) {
    res.status(400).json({ error: err.message });
    return;
  }

  // Handle PostgreSQL foreign key violation error
  if (err.code === '23503') {
    res.status(404).json({ error: 'The requested user or resource does not exist.' });
    return;
  }

  // Handle PostgreSQL unique constraint violation error
  if (err.code === '23505') {
    res.status(409).json({ error: 'This resource already exists.' });
    return;
  }

  // Handle unexpected internal errors safely
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
}
