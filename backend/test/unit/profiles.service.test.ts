import { describe, it, expect, vi, beforeEach } from 'vitest';
import pool from '../../src/config/db';
import { updateProfile, getProfileByUserId } from '../../src/modules/profiles/profiles.service';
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
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [{ id: 42 }] } as any)
      .mockResolvedValueOnce({ rowCount: 1 } as any);

    vi.mocked(mailer.sendPasswordResetEmail).mockRejectedValueOnce(
      new Error('SMTP Connection error')
    );

    await expect(requestPasswordReset('user@example.com')).resolves.not.toThrow();
    spy.mockRestore();
  });

  describe('Security - S1 & S2 Privacy Checks', () => {
    it('should include email, latitude, and longitude when user views their own profile', async () => {
      // 1. User Query
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [
          {
            id: 1,
            username: 'alice',
            email: 'alice@example.com',
            first_name: 'Alice',
            last_name: 'Wonder',
            gender: 'female',
            sexual_preference: 'bisexual',
            biography: 'Hello',
            birthdate: '1995-01-01',
            age: 31,
            fame_rating: '50.0',
            latitude: '13.7563',
            longitude: '100.5018',
            location_name: 'Bangkok',
            is_custom_location: false,
            is_online: true,
            last_seen: null,
          },
        ],
      } as any);

      // 2. Tags Query
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);

      // 3. Pictures Query
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);

      const profile = await getProfileByUserId(1, 1);

      expect(profile?.email).toBe('alice@example.com');
      expect(profile?.latitude).toBe(13.7563);
      expect(profile?.longitude).toBe(100.5018);
      expect(profile?.distance).toBeUndefined();
    });

    it('should redact email, latitude, and longitude and attach distance when viewing another user profile', async () => {
      // 1. Target User Query (User ID: 2)
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [
          {
            id: 2,
            username: 'bob',
            email: 'bob@example.com',
            first_name: 'Bob',
            last_name: 'Builder',
            gender: 'male',
            sexual_preference: 'female',
            biography: 'Hi Bob',
            birthdate: '1990-05-15',
            age: 36,
            fame_rating: '40.0',
            latitude: '13.7367',
            longitude: '100.5231',
            location_name: 'Bangkok',
            is_custom_location: false,
            is_online: false,
            last_seen: null,
          },
        ],
      } as any);

      // 2. Tags Query
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);

      // 3. Pictures Query
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);

      // 4. Viewer Location Query (User ID: 1)
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ latitude: '13.7563', longitude: '100.5018' }],
      } as any);

      // 5. Like Status Check Query
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ viewer_liked_them: false, they_liked_viewer: false }],
      } as any);

      const profile = await getProfileByUserId(2, 1);

      expect(profile?.email).toBeUndefined();
      expect(profile?.latitude).toBeUndefined();
      expect(profile?.longitude).toBeUndefined();
      expect(profile?.distance).toBeGreaterThan(0);
    });
  });
});
