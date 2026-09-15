import multer, { FileFilterCallback } from 'multer';
import { Request } from 'express';
import crypto from 'crypto';

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

// Multer file filter function
// - cb(null, true) -> accept the file
// - cd(new Error(...)) -> reject the file with an error
export function imageFileFilter( req: Request, file: Express.Multer.File, cb: FileFilterCallback ): void {
  if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    cb(null, true);
    return;
  }
  cb(new Error('Invalid file type. Only JPEG, PNG, and WebP are allowed.'));
}

// Multer upload configuration
// randomHash generate 32-char random hex string to prevent
// - file name collisions, overwriting and path traversal attacks
export const uploadMiddleware = multer({
  storage: multer.diskStorage({
    destination: 'uploads/',
    filename: (req, file, cb) => {
      const randomHash = crypto.randomBytes(16).toString('hex');
      const extract = file.mimetype.split('/')[1] || 'png';
      cb(null, `${randomHash}.${extract}`);
    },
  }),
  fileFilter: imageFileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024
  },
});
