// import { describe, it, expect, vi } from 'vitest';
// import { Response } from 'express';
// import jwt from 'jsonwebtoken';
// import { requireAuth, AuthenticatedRequest } from '../../src/middleware/auth.middleware';
// import { env } from '../../src/config/env';
// import { sanitizeString, validateRegisterPayload, validateLoginPayload } from '../../src/validators/auth.validators';
// import { hashPassword, verifyPassword, comparePassword, validatePasswordPolicy } from '../../src/utils/password.util';

// describe('Authentication Domain', () => {
//   describe('Auth Middleware', () => {
//     function createMockResponse(): Response {
//       const res = {} as Response;
//       res.status = vi.fn().mockReturnValue(res);
//       res.json = vi.fn().mockReturnValue(res);
//       return res;
//     }

//     it('checks that 401 is returned if no Authorization header is present', () => {
//       const req = { headers: {} } as AuthenticatedRequest;
//       const res = createMockResponse();
//       const next = vi.fn();

//       requireAuth(req, res, next);

//       expect(res.status).toHaveBeenCalledWith(401);
//       expect(res.json).toHaveBeenCalledWith({ error: 'Authentication token required' });
//       expect(next).not.toHaveBeenCalled();
//     });

//     it('checks that next() is called and req.user is attached if token is valid', () => {
//       const token = jwt.sign({ userId: 1, username: 'testuser' }, env.JWT_SECRET);
//       const req = {
//         headers: { authorization: `Bearer ${token}` },
//       } as AuthenticatedRequest;
//       const res = createMockResponse();
//       const next = vi.fn();

//       requireAuth(req, res, next);

//       expect(req.user).toEqual({ userId: 1, username: 'testuser' });
//       expect(next).toHaveBeenCalled();
//     });
//   });

//   describe('Auth Validators', () => {
//     it('checks that leading/trailing whitespace is stripped without escaping raw characters', () => {
//       const maliciousInput = '   <script>alert("xss")</script>   ';
//       const sanitized = sanitizeString(maliciousInput);
//       expect(sanitized).toBe('<script>alert("xss")</script>');
//     });

//     it('checks that an empty string is returned if input is not a string', () => {
//       expect(sanitizeString(null as unknown as string)).toBe('');
//       expect(sanitizeString(123 as unknown as string)).toBe('');
//     });

//     it('checks that a valid registration payload passes', () => {
//       const payload = {
//         username: 'john_doe',
//         email: 'john@example.com',
//         firstName: 'John',
//         lastName: 'Doe',
//         password: 'SecureP@ssw0rd1!',
//       };

//       const result = validateRegisterPayload(payload);
//       expect(result.isValid).toBe(true);
//       expect(Object.keys(result.errors).length).toBe(0);
//     });

//     it('checks that invalid username formats and weak passwords are rejected', () => {
//       const payload = {
//         username: 'usr!',
//         email: 'invalid-email',
//         firstName: '',
//         lastName: '',
//         password: 'weak',
//       };

//       const result = validateRegisterPayload(payload);
//       expect(result.isValid).toBe(false);
//       expect(result.errors.username).toBeDefined();
//       expect(result.errors.email).toBeDefined();
//       expect(result.errors.firstName).toBeDefined();
//       expect(result.errors.password).toBeDefined();
//     });

//     it('checks that login passes when both username and password are provided', () => {
//       const result = validateLoginPayload({ username: 'john_doe', password: 'Password123!' });
//       expect(result.isValid).toBe(true);
//     });

//     it('checks that login fails when fields are missing', () => {
//       const result = validateLoginPayload({ username: '', password: '' });
//       expect(result.isValid).toBe(false);
//       expect(result.errors.username).toBeDefined();
//       expect(result.errors.password).toBeDefined();
//     });
//   });

//   describe('Password Utility & Cryptography', () => {
//     it('checks that a strong valid password passes policy validation', () => {
//       const result = validatePasswordPolicy('SecureP@ssw0rd!');
//       expect(result.isValid).toBe(true);
//       expect(result.error).toBeUndefined();
//     });

//     it('checks that passwords shorter than 8 characters are rejected', () => {
//       const result = validatePasswordPolicy('Sh0rt!');
//       expect(result.isValid).toBe(false);
//       expect(result.error).toContain('at least 8 characters');
//     });

//     it('checks that passwords without an uppercase letter are rejected', () => {
//       const result = validatePasswordPolicy('password123!');
//       expect(result.isValid).toBe(false);
//       expect(result.error).toContain('uppercase');
//     });

//     it('checks that passwords without a special character are rejected', () => {
//       const result = validatePasswordPolicy('SecurePassword123');
//       expect(result.isValid).toBe(false);
//       expect(result.error).toContain('special character');
//     });

//     it('checks that blacklisted common passwords are rejected', () => {
//       const result = validatePasswordPolicy('password123');
//       expect(result.isValid).toBe(false);
//       expect(result.error).toContain('too common');
//     });

//     it('checks that a raw password is hashed and verified correctly', async () => {
//       const raw = 'MyS3cureP@ssword';
//       const hash = await hashPassword(raw);

//       expect(hash).not.toBe(raw);
//       expect(await comparePassword(raw, hash)).toBe(true);
//       expect(await verifyPassword(raw, hash)).toBe(true);
//       expect(await comparePassword('WrongP@ssword1', hash)).toBe(false);
//     });
//   });
// });


import { describe, it, expect, vi } from 'vitest';
import { Response } from 'express';
import jwt from 'jsonwebtoken';
import { requireAuth, AuthenticatedRequest } from '../../src/middleware/auth.middleware';
import { env } from '../../src/config/env';
import { sanitizeString, validateRegisterPayload, validateLoginPayload } from '../../src/validators/auth.validators';
import { hashPassword, verifyPassword, comparePassword, validatePasswordPolicy } from '../../src/utils/password.util';

describe('Authentication Domain', () => {
  describe('Auth Middleware', () => {
    function createMockResponse(): Response {
      const res = {} as Response;
      res.status = vi.fn().mockReturnValue(res);
      res.json = vi.fn().mockReturnValue(res);
      return res;
    }

    it('checks that 401 is returned if no Authorization header is present', () => {
      const req = { headers: {} } as AuthenticatedRequest;
      const res = createMockResponse();
      const next = vi.fn();

      requireAuth(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({ error: 'Authentication token required' });
      expect(next).not.toHaveBeenCalled();
    });

    it('checks that 401 is returned if Authorization header format is invalid', () => {
      const req = { headers: { authorization: 'InvalidTokenFormat' } } as AuthenticatedRequest;
      const res = createMockResponse();
      const next = vi.fn();

      requireAuth(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({ error: 'Invalid token format' });
      expect(next).not.toHaveBeenCalled();
    });

    it('checks that 401 is returned if JWT token is invalid or expired', () => {
      const req = { headers: { authorization: 'Bearer invalid.jwt.token' } } as AuthenticatedRequest;
      const res = createMockResponse();
      const next = vi.fn();

      requireAuth(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({ error: 'Invalid or expired token' });
      expect(next).not.toHaveBeenCalled();
    });

    it('checks that next() is called and req.user is attached if token is valid', () => {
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

  describe('Auth Validators', () => {
    it('checks that leading/trailing whitespace is stripped without escaping raw characters', () => {
      const maliciousInput = '   <script>alert("xss")</script>   ';
      const sanitized = sanitizeString(maliciousInput);
      expect(sanitized).toBe('<script>alert("xss")</script>');
    });

    it('checks that an empty string is returned if input is not a string', () => {
      expect(sanitizeString(null as unknown as string)).toBe('');
      expect(sanitizeString(123 as unknown as string)).toBe('');
    });

    it('checks that a valid registration payload passes validation', () => {
      const payload = {
        username: 'john_doe',
        email: 'john@example.com',
        firstName: 'John',
        lastName: 'Doe',
        password: 'SecureP@ssw0rd1!',
      };

      const result = validateRegisterPayload(payload);
      expect(result.isValid).toBe(true);
      expect(Object.keys(result.errors).length).toBe(0);
    });

    it('checks that invalid username formats, malformed emails, and weak passwords are rejected', () => {
      const payload = {
        username: 'usr!',
        email: 'invalid-email',
        firstName: '',
        lastName: '',
        password: 'weak',
      };

      const result = validateRegisterPayload(payload);
      expect(result.isValid).toBe(false);
      expect(result.errors.username).toBeDefined();
      expect(result.errors.email).toBeDefined();
      expect(result.errors.firstName).toBeDefined();
      expect(result.errors.password).toBeDefined();
    });

    it('checks that login validation passes when both username and password are provided', () => {
      const result = validateLoginPayload({ username: 'john_doe', password: 'Password123!' });
      expect(result.isValid).toBe(true);
    });

    it('checks that login validation fails when fields are missing or empty', () => {
      const result = validateLoginPayload({ username: '', password: '' });
      expect(result.isValid).toBe(false);
      expect(result.errors.username).toBeDefined();
      expect(result.errors.password).toBeDefined();
    });
  });

  describe('Password Utility & Cryptography', () => {
    it('checks that a strong valid password passes policy validation', () => {
      const result = validatePasswordPolicy('SecureP@ssw0rd!');
      expect(result.isValid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('checks that passwords shorter than 8 characters are rejected', () => {
      const result = validatePasswordPolicy('Sh0rt!');
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('at least 8 characters');
    });

    it('checks that passwords without an uppercase letter are rejected', () => {
      const result = validatePasswordPolicy('password123!');
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('uppercase');
    });

    it('checks that passwords without a lowercase letter are rejected', () => {
      const result = validatePasswordPolicy('PASSWORD123!');
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('lowercase');
    });

    it('checks that passwords without a number are rejected', () => {
      const result = validatePasswordPolicy('SecurePassword!');
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('number');
    });

    it('checks that passwords without a special character are rejected', () => {
      const result = validatePasswordPolicy('SecurePassword123');
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('special character');
    });

    it('checks that blacklisted common passwords are rejected', () => {
      const result = validatePasswordPolicy('password123');
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('too common');
    });

    it('checks that a raw password is hashed and verified correctly', async () => {
      const raw = 'MyS3cureP@ssword';
      const hash = await hashPassword(raw);

      expect(hash).not.toBe(raw);
      expect(await comparePassword(raw, hash)).toBe(true);
      expect(await verifyPassword(raw, hash)).toBe(true);
      expect(await comparePassword('WrongP@ssword1', hash)).toBe(false);
    });
  });
});
