import { describe, it, expect } from 'vitest';
import {
  sanitizeString,
  validateRegisterPayload,
  validateLoginPayload,
} from '../../src/validators/auth.validators';

describe('Auth Validators', () => {
  describe('sanitizeString', () => {
    it('should strip leading/trailing whitespace and escape HTML characters', () => {
      const maliciousInput = '  <script>alert("xss")</script>  ';
      const sanitized = sanitizeString(maliciousInput);
      expect(sanitized).toBe('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
    });

    it('should return an empty string if input is not a string', () => {
      expect(sanitizeString(null as unknown as string)).toBe('');
      expect(sanitizeString(123 as unknown as string)).toBe('');
    });
  });

  describe('validateRegisterPayload', () => {
    it('should pass for a valid registration payload', () => {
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

    it('should reject invalid username formats and weak passwords', () => {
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
  });

  describe('validateLoginPayload', () => {
    it('should pass when both username and password are provided', () => {
      const result = validateLoginPayload({ username: 'john_doe', password: 'Password123!' });
      expect(result.isValid).toBe(true);
    });

    it('should fail when fields are missing', () => {
      const result = validateLoginPayload({ username: '', password: '' });
      expect(result.isValid).toBe(false);
      expect(result.errors.username).toBeDefined();
      expect(result.errors.password).toBeDefined();
    });
  });
});
