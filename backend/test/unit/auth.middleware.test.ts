import { describe, it, expect, vi } from 'vitest';
import { Response } from 'express';
import jwt from 'jsonwebtoken';
import { requireAuth, AuthenticatedRequest } from '../../src/middleware/auth.middleware';
import { env } from '../../src/config/env';

function createMockResponse(): Response {
  const res = {} as Response;
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res;
}

describe('Auth Middleware', () => {
  it('should return 401 if no Authorization header is present', () => {
    const req = { headers: {} } as AuthenticatedRequest;
    const res = createMockResponse();
    const next = vi.fn();

    requireAuth(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: 'Authentication token required' });
    expect(next).not.toHaveBeenCalled();
  });

  it('should call next() and attach req.user if token is valid', () => {
    const token = jwt.sign({ userId: 1, username: 'testuser' }, env.JWT_SECRET);
    const req = {
      headers: { authorization: `Bearer ${token}` },
    } as AuthenticatedRequest;
    const res = createMockResponse();
    const next = vi.fn();

    requireAuth(req, res, next);

    expect(req.user).toEqual({ userId: 1, username: 'testuser' });
    expect(next).toHaveBeenCalled();
  });
});
