import { describe, it, expect, vi, beforeEach } from 'vitest';
import { updateProfile, getProfileByUserId } from '../../src/modules/profiles/profiles.service';
import { verifyEmailToken } from '../../src/modules/auth/auth.service';
import { reportUser } from '../../src/modules/interactions/interactions.service';
import pool from '../../src/config/db';

vi.mock('../../src/config/db', () => ({
  default: {
    query: vi.fn(),
    connect: vi.fn(),
  },
}));

describe('Matcha Backend Security & Data Integrity Fixes', () => {
  let mockClient: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockClient = {
      query: vi.fn(),
      release: vi.fn(),
    };
    vi.mocked(pool.connect).mockResolvedValue(mockClient);
  });

  describe('Email Verification & Token Expiry', () => {
    it('should reject verification if token is expired or invalid', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);

      await expect(verifyEmailToken('expired_token_abc')).rejects.toThrow(
        'Invalid or expired verification token'
      );
    });

    it('should successfully swap pending_email to email on valid token', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [{ id: 42 }] } as any);

      await expect(verifyEmailToken('valid_token_123')).resolves.not.toThrow();

      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE users'),
        expect.arrayContaining(['valid_token_123'])
      );
    });
  });

  describe('Block Enforcement on Profile Access', () => {
    it('should throw an error if the target user has blocked the viewer', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [{}] } as any);

      await expect(getProfileByUserId(1, 2)).rejects.toThrow('Profile unavailable');
    });
  });

  describe('Reporting Constraints', () => {
    it('should throw a conflict error if a user reports someone twice', async () => {
      const uniqueViolationError: any = new Error('Unique violation');
      uniqueViolationError.code = '23505';

      vi.mocked(pool.query).mockRejectedValueOnce(uniqueViolationError);

      await expect(reportUser(1, 2, 'Spam')).rejects.toThrow(
        'You have already reported this user'
      );
    });
  });

  describe('Biography Length Validation', () => {
    it('should reject a biography exceeding 500 characters', async () => {
      const longBio = 'a'.repeat(501);

      await expect(
        updateProfile(1, { biography: longBio })
      ).rejects.toThrow('Biography must not exceed 500 characters');
    });
  });
});
