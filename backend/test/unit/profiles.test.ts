import { describe, it, expect, vi, beforeEach } from 'vitest';
import pool from '../../src/config/db';
import {
  getProfileViews,
  getProfileLikes,
  getProfileByUserId,
  updateProfile,
} from '../../src/modules/profiles/profiles.service';
import { queryIsProfileComplete } from '../../src/modules/browsing/browsing.service';
import { calculateDistanceKm } from '../../src/utils/distance.util';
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

describe('Profiles & Distance Domain', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Haversine Distance Utility', () => {
    it('checks that 0 km is returned for identical coordinates', () => {
      const dist = calculateDistanceKm(13.7563, 100.5018, 13.7563, 100.5018);
      expect(dist).toBe(0);
    });

    it('checks that distance between Bangkok and Chiang Mai is accurately calculated (~580 km)', () => {
      const dist = calculateDistanceKm(13.7563, 100.5018, 18.7883, 98.9853);
      expect(dist).toBeGreaterThan(570);
      expect(dist).toBeLessThan(600);
    });
  });

  describe('Profile Completeness Gate', () => {
    it('checks that false is returned if user profile does not exist', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);
      const complete = await queryIsProfileComplete(1);
      expect(complete).toBe(false);
    });

    it('checks that false is returned if bio, gender, or orientation are missing', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: null, sexual_preference: 'bisexual', biography: 'Hello world', latitude: 13.75, longitude: 100.5, avatar_count: '1' }],
      } as any);
      const complete = await queryIsProfileComplete(1);
      expect(complete).toBe(false);
    });

    it('checks that false is returned if location coordinates are missing', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'male', sexual_preference: 'bisexual', biography: 'Hello world', latitude: null, longitude: null, avatar_count: '1' }],
      } as any);
      const complete = await queryIsProfileComplete(1);
      expect(complete).toBe(false);
    });

    it('checks that false is returned if avatar count is zero', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'male', sexual_preference: 'bisexual', biography: 'Hello world', latitude: 13.75, longitude: 100.5, avatar_count: '0' }],
      } as any);
      const complete = await queryIsProfileComplete(1);
      expect(complete).toBe(false);
    });

    it('checks that true is returned when all profile fields and avatar are present', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ gender: 'male', sexual_preference: 'bisexual', biography: 'Coding student', latitude: 13.7563, longitude: 100.5018, avatar_count: '1' }],
      } as any);
      const complete = await queryIsProfileComplete(1);
      expect(complete).toBe(true);
    });
  });

  describe('Profile Interactivity (Views, Likes & Privacy S1/S2)', () => {
    it('checks that profile views are fetched for current user', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ user_id: 2, username: 'bob', first_name: 'Bob', last_name: 'Smith', avatar_url: 'http://example.com/bob.jpg', timestamp: new Date() }],
      } as any);
      const views = await getProfileViews(1);
      expect(views).toHaveLength(1);
      expect(views[0].username).toBe('bob');
    });

    it('checks that profile likes are fetched for current user', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ user_id: 3, username: 'alice', first_name: 'Alice', last_name: 'Jones', avatar_url: 'http://example.com/alice.jpg', timestamp: new Date() }],
      } as any);
      const likes = await getProfileLikes(1);
      expect(likes).toHaveLength(1);
      expect(likes[0].username).toBe('alice');
    });

    it('checks that email, latitude, and longitude are included when viewing own profile', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ id: 1, username: 'alice', email: 'alice@example.com', first_name: 'Alice', last_name: 'Wonder', gender: 'female', sexual_preference: 'bisexual', biography: 'Hello', birthdate: '1995-01-01', age: 31, fame_rating: '50.0', latitude: '13.7563', longitude: '100.5018', location_name: 'Bangkok', is_custom_location: false, is_online: true, last_seen: null }],
      } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);

      const profile = await getProfileByUserId(1, 1);
      expect(profile?.email).toBe('alice@example.com');
      expect(profile?.latitude).toBe(13.7563);
      expect(profile?.longitude).toBe(100.5018);
      expect(profile?.distance).toBeUndefined();
    });

    it('checks that email and exact GPS coordinates are redacted for third-party profile views (S1/S2)', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any); // block check query (Item 3)
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ id: 2, username: 'bob', email: 'bob@example.com', first_name: 'Bob', last_name: 'Smith', fame_rating: '4.5', latitude: '13.7367', longitude: '100.5231', location_name: 'Bangkok', is_custom_location: false, is_online: true, last_seen: null }],
      } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any); // tags
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any); // pictures
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [{ latitude: '13.7563', longitude: '100.5018' }] } as any); // viewer location
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [{ viewer_liked_them: true, they_liked_viewer: false }] } as any); // like check

      const profile = await getProfileByUserId(2, 1);
      expect(profile?.email).toBeUndefined();
      expect(profile?.latitude).toBeUndefined();
      expect(profile?.longitude).toBeUndefined();
      expect(profile?.hasLikedTarget).toBe(true);
      expect(profile?.distance).toBeGreaterThan(0);
    });
  });

  it('checks that hasPassword is true when viewing own profile for a standard password user', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{
          id: 1,
          username: 'alice',
          email: 'alice@example.com',
          has_password: true, // <-- standard user has password hash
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
          last_seen: null
        }],
      } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);

      const profile = await getProfileByUserId(1, 1);
      expect(profile?.email).toBe('alice@example.com');
      expect(profile?.hasPassword).toBe(true);
    });

    it('checks that hasPassword is false when viewing own profile for a 42-only user', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{
          id: 2,
          username: 'bob_42',
          email: 'bob@student.42.fr',
          has_password: false,
          first_name: 'Bob',
          last_name: 'Student',
          gender: 'male',
          sexual_preference: 'bisexual',
          biography: '42 Bangkok',
          birthdate: '1998-01-01',
          age: 28,
          fame_rating: '10.0',
          latitude: '13.7563',
          longitude: '100.5018',
          location_name: 'Bangkok',
          is_custom_location: false,
          is_online: true,
          last_seen: null
        }],
      } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);

      const profile = await getProfileByUserId(2, 2);
      expect(profile?.email).toBe('bob@student.42.fr');
      expect(profile?.hasPassword).toBe(false);
    });

  describe('Profile Updates & Age Rules', () => {
    let mockClient: any;
    beforeEach(() => {
      mockClient = { query: vi.fn(), release: vi.fn() };
      vi.mocked(pool.connect).mockResolvedValue(mockClient as any);
    });

    it('checks that profile update is rejected if user is under 18', async () => {
      const underageDate = new Date();
      underageDate.setFullYear(underageDate.getFullYear() - 16);
      await expect(updateProfile(1, { birthdate: underageDate.toISOString().split('T')[0] })).rejects.toThrow('You must be at least 18 years old.');
    });

    it('checks that profile update is rejected if updated email is already in use', async () => {
      mockClient.query
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({ rows: [{ email: 'old@example.com' }] })
        .mockResolvedValueOnce({ rows: [{ id: 99 }] });

      await expect(updateProfile(1, { email: 'duplicate@example.com' })).rejects.toThrow('Email address is already in use by another account.');
    });

    it('checks that SMTP mailer errors on password reset are swallowed to prevent account enumeration', async () => {
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [{ id: 42 }] } as any).mockResolvedValueOnce({ rowCount: 1 } as any);
      vi.mocked(mailer.sendPasswordResetEmail).mockRejectedValueOnce(new Error('SMTP error'));
      await expect(requestPasswordReset('user@example.com')).resolves.not.toThrow();
      spy.mockRestore();
    });
  });
});
