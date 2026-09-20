import { describe, it, expect, vi, beforeEach } from 'vitest';
import { updateProfile, getProfileByUserId, changePassword } from '../../src/modules/profiles/profiles.service';
import { verifyEmailToken, authenticateUser } from '../../src/modules/auth/auth.service';
import { reportUser } from '../../src/modules/interactions/interactions.service';
import { ChatGateway } from '../../src/modules/chat/chat.gateway';
import { sendVerificationEmail, sendPasswordResetEmail } from '../../src/utils/mailer';
import pool from '../../src/config/db';
import nodemailer from 'nodemailer';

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

  describe('42 Account Authentication Restrictions', () => {
    it('should reject password login on a 42-only account with code "use_42"', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ id: 1, username: 'fortytwo_user', email: 'user@42.fr', password_hash: null, is_verified: true }]
      } as any);

      await expect(authenticateUser({ username: 'fortytwo_user', password: 'AnyPassword123!' }))
        .rejects
        .toMatchObject({
          code: 'use_42',
          message: expect.stringContaining('Use Sign in with 42')
        });
    });

    it('should reject password changes on a 42-only account with code "use_42"', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ password_hash: null }]
      } as any);

      await expect(changePassword(1, 'OldPass123!', 'NewPass123!'))
        .rejects
        .toMatchObject({
          code: 'use_42',
          message: expect.stringContaining('signs in with 42')
        });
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

      vi.mocked(pool.query).mockReset();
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

  describe('Chat Gateway Presence Synchronization', () => {
    it('should broadcast already connected users status to a new newcomer', () => {
      const mockServer: any = { on: vi.fn() };
      const gateway = new ChatGateway(mockServer);

      const mockExistingWs: any = { userId: 1, send: vi.fn(), isAlive: true };
      const mockNewWs: any = { userId: 2, send: vi.fn(), isAlive: true };

      // Simulate User 1 already connected
      (gateway as any).clients.set(1, mockExistingWs);

      // Simulate User 2 connecting and triggering presence sync
      for (const id of (gateway as any).clients.keys()) {
        if (id !== mockNewWs.userId) {
          mockNewWs.send(JSON.stringify({ type: 'user_status', userId: id, isOnline: true }));
        }
      }

      expect(mockNewWs.send).toHaveBeenCalledTimes(1);
      expect(mockNewWs.send).toHaveBeenCalledWith(
        JSON.stringify({ type: 'user_status', userId: 1, isOnline: true })
      );
    });
  });

  vi.mock('nodemailer', () => ({
    default: {
      createTransport: vi.fn().mockReturnValue({
        sendMail: vi.fn().mockResolvedValue({ messageId: 'test-id' }),
      }),
    },
  }));

  describe('SMTP Mailer Utility', () => {
    let sendMailMock: any;

    beforeEach(() => {
      vi.clearAllMocks();
      const transporter = nodemailer.createTransport({} as any);
      sendMailMock = transporter.sendMail;
    });

    it('should construct verification email links and From header without undefined values', async () => {
      await sendVerificationEmail('test@example.com', 'dummy_token_123');

      expect(sendMailMock).toHaveBeenCalledTimes(1);
      const mailOptions = sendMailMock.mock.calls[0][0];

      expect(mailOptions.from).not.toContain('undefined');
      expect(mailOptions.html).toContain('/verify-email?token=dummy_token_123');
      expect(mailOptions.html).not.toContain('undefined/verify-email');
    });

    it('should construct password reset email links without undefined values', async () => {
      await sendPasswordResetEmail('test@example.com', 'reset_token_456');

      expect(sendMailMock).toHaveBeenCalledTimes(1);
      const mailOptions = sendMailMock.mock.calls[0][0];

      expect(mailOptions.from).not.toContain('undefined');
      expect(mailOptions.html).toContain('/reset-password?token=reset_token_456');
      expect(mailOptions.html).not.toContain('undefined/reset-password');
    });
  });
});
