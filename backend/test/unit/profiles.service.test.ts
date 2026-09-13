import { describe, it, expect, vi, beforeEach } from 'vitest';
import pool from '../../src/config/db';
import { updateProfile } from '../../src/modules/profiles/profiles.service';
import { requestPasswordReset } from '../../src/modules/auth/auth.service';
import * as mailer from '../../src/utils/mailer';

vi.mock('../../src/config/db', () => ({
  default: {
    connect: vi.fn(),
    query: vi.fn(),
  },
}));

vi.mock('../../src/utils/mailer', () => ({
  sendVerificationEmail: vi.fn().mockResolvedValue(true),
  sendPasswordResetEmail: vi.fn(),
}));

describe('Profiles Service - Audited Edge Cases', () => {
  let mockClient: any;

  beforeEach(() => {
    vi.clearAllMocks();

    mockClient = {
      query: vi.fn(),
      release: vi.fn(),
    };

    vi.mocked(pool.connect).mockResolvedValue(mockClient as any);
  });

  it('should reject profile update if user is under 18', async () => {
    const underageDate = new Date();
    underageDate.setFullYear(underageDate.getFullYear() - 16);

    await expect(
      updateProfile(1, { birthdate: underageDate.toISOString().split('T')[0] })
    ).rejects.toThrow('You must be at least 18 years old.');
  });

  it('should throw error if updated email is already in use by another account', async () => {
    mockClient.query
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ rows: [{ email: 'old@example.com' }] })
      .mockResolvedValueOnce({ rows: [{ id: 99 }] });

    await expect(
      updateProfile(1, { email: 'duplicate@example.com' })
    ).rejects.toThrow('Email address is already in use by another account.');
  });

  it('should generate verification token and set is_verified false when email changes', async () => {
    mockClient.query
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ rows: [{ email: 'old@example.com' }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({});

    await updateProfile(1, { email: 'new_unique@example.com' });

    // Verify UPDATE query was executed with emailChanged = true
    const updateUsersCall = mockClient.query.mock.calls[3];
    expect(updateUsersCall[0]).toContain('UPDATE users');
    expect(updateUsersCall[1][2]).toBe('new_unique@example.com');
    expect(updateUsersCall[1][3]).toBe(true);
    expect(updateUsersCall[1][4]).toBeDefined();
  });

  it('should swallow SMTP mailer errors on password reset to prevent account enumeration', async () => {
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [{ id: 42 }] } as any)
      .mockResolvedValueOnce({ rowCount: 1 } as any);

    vi.mocked(mailer.sendPasswordResetEmail).mockRejectedValueOnce(
      new Error('SMTP Connection error')
    );

    await expect(requestPasswordReset('user@example.com')).resolves.not.toThrow();
  });
});
