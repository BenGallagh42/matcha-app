import { describe, it, expect } from 'vitest';
import { hashPassword, verifyPassword, comparePassword, validatePasswordPolicy } from '../../src/utils/password.util';

describe('Password Utility', () => {
  describe('validatePasswordPolicy', () => {
    it('should pass for a strong valid password', () => {
      const result = validatePasswordPolicy('SecureP@ssw0rd!');
      expect(result.isValid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should reject passwords shorter than 8 characters', () => {
      const result = validatePasswordPolicy('Sh0rt!');
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('at least 8 characters');
    });

    it('should reject passwords without an uppercase letter', () => {
      const result = validatePasswordPolicy('password123!');
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('uppercase');
    });

    it('should reject passwords without a special character', () => {
      const result = validatePasswordPolicy('SecurePassword123');
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('special character');
    });

    it('should reject blacklisted common passwords', () => {
      const result = validatePasswordPolicy('password123');
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('too common');
    });
  });

  describe('hashPassword and comparePassword / verifyPassword', () => {
    it('should hash a raw password and verify correctly', async () => {
      const raw = 'MyS3cureP@ssword';
      const hash = await hashPassword(raw);

      expect(hash).not.toBe(raw);
      expect(await comparePassword(raw, hash)).toBe(true);
      expect(await verifyPassword(raw, hash)).toBe(true);
      expect(await comparePassword('WrongP@ssword1', hash)).toBe(false);
    });
  });
});
