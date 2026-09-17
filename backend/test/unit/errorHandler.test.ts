import { describe, it, expect, vi, beforeEach } from 'vitest';
import { errorHandler } from '../../src/middleware/errorHandler.middleware';
import { AppError } from '../../src/utils/errors';
import multer from 'multer';

describe('Error Handling Middleware - Comprehensive Suite', () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockReq = {};
    mockRes = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };
    mockNext = vi.fn();
    // Suppress console.error during 500 fallback tests to keep test output clean
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  describe('Check AppError and System errors', () => {
    it('should handle custom AppError instances with their given status code', () => {
      const error = new AppError('Custom business failure', 422);

      errorHandler(error, mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(422);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'Custom business failure' });
    });

    it('should handle file system ENOENT or 404 status errors', () => {
      const error: any = new Error('Not found');
      error.code = 'ENOENT';

      errorHandler(error, mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'File or resource not found' });
    });

    it('should handle Multer file upload errors with 400', () => {
      const error = new multer.MulterError('LIMIT_FILE_SIZE');

      errorHandler(error, mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(expect.objectContaining({ error: expect.any(String) }));
    });

    it('should handle invalid file type error strings', () => {
      const error = new Error('Invalid file type uploaded');

      errorHandler(error, mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'Invalid file type uploaded' });
    });

    it('should handle PostgreSQL foreign key violation (23503)', () => {
      const error: any = new Error('FK violation');
      error.code = '23503';

      errorHandler(error, mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'The requested user or resource does not exist.' });
    });

    it('should handle PostgreSQL unique constraint violation (23505)', () => {
      const error: any = new Error('Duplicate key value');
      error.code = '23505';

      errorHandler(error, mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(409);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'This resource already exists.' });
    });

    it('should fall back to 500 for unhandled internal errors', () => {
      const error = new Error('Something catastrophic happened');

      errorHandler(error, mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'Internal server error' });
    });
  });

  describe('Check domain error status map', () => {
    const domainTestCases = [
      ['Profile incomplete', 403],
      ['Profile not found', 404],
      ['Profile unavailable', 403],
      ['Biography must not exceed', 400],
      ['Chat restricted', 403],
      ['You cannot like your own profile', 400],
      ['You cannot unlike yourself', 400],
      ['You cannot report yourself', 400],
      ['You have already reported this user', 409],
      ['You cannot block yourself', 400],
      ['You cannot unblock yourself', 400],
      ['Cannot perform this action due to an active block', 403],
      ['You must upload a profile picture before liking users', 403],
      ['Maximum limit of 5 pictures reached', 400],
      ['Picture not found or unauthorized', 404],
      ['Invalid birthdate format', 400],
      ['You must be at least 18 years old', 400],
      ['Please provide a valid email address', 400],
      ['Email address is already in use by another account', 409],
      ['User not found', 404],
      ['Invalid user ID', 400],
    ] as const;

    it.each(domainTestCases)('should map "%s" to status %i', (prefix, expectedStatus) => {
      const error = new Error(`${prefix}: additional context details`);

      errorHandler(error, mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(expectedStatus);
      expect(mockRes.json).toHaveBeenCalledWith({ error: error.message });
    });
  });
});
