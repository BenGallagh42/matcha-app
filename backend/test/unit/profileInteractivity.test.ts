import { describe, it, expect, vi, beforeEach } from 'vitest';
import pool from '../../src/config/db';
import {
  getProfileViews,
  getProfileLikes,
  getProfileByUserId,
} from '../../src/modules/profiles/profiles.service';

vi.mock('../../src/config/db', () => ({
  default: {
    query: vi.fn(),
  },
}));

describe('Profile Interactivity (Views & Likes)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should fetch profile views for current user', async () => {
    vi.mocked(pool.query).mockResolvedValueOnce({
      rows: [
        {
          user_id: 2,
          username: 'bob',
          first_name: 'Bob',
          last_name: 'Smith',
          avatar_url: 'http://example.com/bob.jpg',
          timestamp: new Date(),
        },
      ],
    } as any);

    const views = await getProfileViews(1);
    expect(views).toHaveLength(1);
    expect(views[0].username).toBe('bob');
    expect(views[0].avatarUrl).toBe('http://example.com/bob.jpg');
  });

  it('should fetch profile likes for current user', async () => {
    vi.mocked(pool.query).mockResolvedValueOnce({
      rows: [
        {
          user_id: 3,
          username: 'alice',
          first_name: 'Alice',
          last_name: 'Jones',
          avatar_url: 'http://example.com/alice.jpg',
          timestamp: new Date(),
        },
      ],
    } as any);

    const likes = await getProfileLikes(1);
    expect(likes).toHaveLength(1);
    expect(likes[0].username).toBe('alice');
  });

  it('should set hasLikedTarget as true when viewer has liked target profile', async () => {
    // 1. base user query
    vi.mocked(pool.query).mockResolvedValueOnce({
      rows: [
        {
          id: 2,
          username: 'bob',
          email: 'bob@example.com',
          first_name: 'Bob',
          last_name: 'Smith',
          fame_rating: '4.5',
          latitude: null,
          longitude: null,
          location_name: null,
          is_custom_location: false,
          is_online: true,
          last_seen: null,
        },
      ],
    } as any);

    // 2. tags query
    vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);

    // 3. pictures query
    vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);

    // 4. viewer location query (for distance calculation)
    vi.mocked(pool.query).mockResolvedValueOnce({
      rows: [{ latitude: '13.7563', longitude: '100.5018' }],
    } as any);

    // 5. mutual like check query
    vi.mocked(pool.query).mockResolvedValueOnce({
      rows: [{ viewer_liked_them: true, they_liked_viewer: false }],
    } as any);

    const profile = await getProfileByUserId(2, 1);

    expect(profile).not.toBeNull();
    expect(profile?.hasLikedTarget).toBe(true);
    expect(profile?.hasLikedViewer).toBe(false);
    expect(profile?.isConnected).toBe(false);
  });
});
