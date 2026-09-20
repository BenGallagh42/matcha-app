import { describe, it, expect, vi } from 'vitest';
import { Request, Response } from 'express';
import { authLimiter, fortyTwoLimiter } from '../../src/middleware/rateLimiter';

describe('Rate Limiter Middleware', () => {
  function createMockResponse(): Response {
    const res = {} as any;
    res.status = vi.fn().mockReturnValue(res);
    res.json = vi.fn().mockReturnValue(res);
    res.redirect = vi.fn().mockReturnValue(res);
    res.setHeader = vi.fn().mockReturnValue(res);
    res.getHeader = vi.fn().mockReturnValue(res);
    res.removeHeader = vi.fn().mockReturnValue(res);
    res.once = vi.fn();
    res.on = vi.fn();
    res.headersSent = false;
    return res;
  }

  describe('Auth Limiter (Point 7)', () => {
    it('checks that authLimiter allows valid requests to pass through via next()', async () => {
      const req = { ip: '127.0.0.1', headers: {}, get: () => '' } as unknown as Request;
      const res = createMockResponse();
      const next = vi.fn();

      await authLimiter(req, res, next);
      expect(next).toHaveBeenCalled();
    });
  });

  describe('FortyTwo OAuth Limiter (Point 1 & 7)', () => {
    it('checks that fortyTwoLimiter allows valid requests to pass through via next()', async () => {
      const req = { ip: '127.0.0.1', headers: {}, get: () => '' } as unknown as Request;
      const res = createMockResponse();
      const next = vi.fn();

      await fortyTwoLimiter(req, res, next);
      expect(next).toHaveBeenCalled();
    });
  });
});
