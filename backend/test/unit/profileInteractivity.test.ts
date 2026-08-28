import { describe, it, expect, vi, beforeEach } from 'vitest';
import pool from '../../src/config/db';
import { getProfileViews, getProfileLikes } from '../../src/modules/profiles/profiles.service';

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
});
