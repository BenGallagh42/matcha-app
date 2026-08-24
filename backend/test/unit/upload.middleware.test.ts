import { describe, it, expect, vi } from 'vitest';
import { Request } from 'express';
import { FileFilterCallback } from 'multer';
import { imageFileFilter } from '../../src/middleware/upload.middleware';

describe('Upload Middleware Filter', () => {
  it('should accept valid image mime types (jpeg, png, webp)', () => {
    const req = {} as Request;
    const file = { mimetype: 'image/png' } as Express.Multer.File;
    const cb = vi.fn() as unknown as FileFilterCallback;

    imageFileFilter(req, file, cb);

    expect(cb).toHaveBeenCalledWith(null, true);
  });

  it('should reject invalid mime types (e.g., pdf or exe)', () => {
    const req = {} as Request;
    const file = { mimetype: 'application/pdf' } as Express.Multer.File;
    const cb = vi.fn() as unknown as FileFilterCallback;

    imageFileFilter(req, file, cb);

    expect(cb).toHaveBeenCalledWith(expect.any(Error));
  });
});
