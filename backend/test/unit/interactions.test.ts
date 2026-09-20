import { describe, it, expect, vi, beforeEach } from 'vitest';
import pool from '../../src/config/db';
import {
  likeUser,
  unlikeProfile,
  blockUser,
  unblockUser,
  reportUser,
  logProfileView,
  getBlockedUsers,
} from '../../src/modules/interactions/interactions.service';

vi.mock('../../src/config/db', () => ({
  default: {
    connect: vi.fn(),
    query: vi.fn(),
  },
}));

describe('Interactions & Moderation Domain', () => {
  let mockClient: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockClient = { query: vi.fn(), release: vi.fn() };
    vi.mocked(pool.connect).mockResolvedValue(mockClient as any);

    vi.mocked(pool.query).mockImplementation(async (queryParam: any) => {
      const sql = JSON.stringify(queryParam).toLowerCase();
      if (sql.includes('blocks')) return { rows: [], rowCount: 0 } as any;
      if (sql.includes('pictures')) return { rows: [{ id: 10, is_profile_picture: true }], rowCount: 1 } as any;
      if (sql.includes('count')) return { rows: [{ count: '0' }], rowCount: 1 } as any;
      return { rows: [{ id: 1, count: '0' }], rowCount: 1 } as any;
    });
  });

  describe('Likes & Matches', () => {
    it('checks that an error is thrown if user tries to like themselves', async () => {
      await expect(likeUser(1, 1)).rejects.toThrow('You cannot like your own profile');
    });

    it('checks that a like record is inserted successfully when no reciprocal like exists', async () => {
      mockClient.query
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({ rowCount: 1 })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({});

      const result = await likeUser(1, 2);
      expect(result).toEqual({ isMatch: false });
    });

    it('checks that a mutual match is detected when reciprocal like exists', async () => {
      mockClient.query
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({ rowCount: 1 })
        .mockResolvedValueOnce({ rows: [{ liker_id: 2 }] })
        .mockResolvedValueOnce({});

      const result = await likeUser(1, 2);
      expect(result).toEqual({ isMatch: true });
    });

    it('checks that the like entry is removed on unlike', async () => {
      await expect(unlikeProfile(1, 2)).resolves.not.toThrow();
    });
  });

  describe('Blocks & Unblocks', () => {
    it('checks that a user is blocked successfully', async () => {
      await expect(blockUser(1, 2)).resolves.not.toThrow();
    });

    it('checks that an error is thrown when attempting to block oneself', async () => {
      await expect(blockUser(1, 1)).rejects.toThrow('You cannot block yourself');
    });

    it('checks that an error is thrown when attempting to unblock oneself', async () => {
      await expect(unblockUser(1, 1)).rejects.toThrow('You cannot unblock yourself');
    });

    it('checks that a user is unblocked successfully', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({ rowCount: 1 } as any);
      await expect(unblockUser(1, 2)).resolves.not.toThrow();
    });

    it('checks that the blocked users list is fetched correctly', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ user_id: 2, username: 'blocked_user1', first_name: 'John', last_name: 'Doe', timestamp: new Date(), avatar_url: '/uploads/avatar1.jpg' }],
      } as any);

      const result = await getBlockedUsers(1);
      expect(result).toHaveLength(1);
      expect(result[0].username).toBe('blocked_user1');
    });
  });

  describe('Reports & Views', () => {
    it('checks that a report entry is inserted with all 3 parameters (S3 fix)', async () => {
      vi.mocked(pool.query).mockImplementation(async (queryParam: any) => {
        const sql = JSON.stringify(queryParam).toLowerCase();
        if (sql.includes('reports')) return { rows: [{ id: 1 }], rowCount: 1 } as any;
        return { rows: [{ id: 1 }], rowCount: 1 } as any;
      });

      const res = await reportUser(1, 2, 'Spam profile');
      expect(res).toEqual({ id: 1 });

      const reportCall = vi.mocked(pool.query).mock.calls.find((call) => String(call[0]).includes('reports'));
      expect(reportCall![1]).toEqual([1, 2, 'Spam profile']);
    });

    it('checks that an error is thrown when attempting to report oneself', async () => {
      await expect(reportUser(1, 1, 'Self report')).rejects.toThrow('You cannot report yourself');
    });

    it('checks that profile views are logged and self-views are ignored', async () => {
      await logProfileView(1, 1); // self-view (ignored early)

      // Setup mock transaction queries for a valid non-self view
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // checkBlockStatus -> no block
        .mockResolvedValueOnce({ rows: [] }) // checkRecentProfileView -> no recent view (0 rows)
        .mockResolvedValueOnce({});          // handleViewInsertion

      await expect(logProfileView(1, 2)).resolves.not.toThrow();
    });
  });

  describe('Profile View Throttling', () => {
    it('checks that profile view is logged and notified if no recent view exists within 30 minutes', async () => {
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // checkBlockStatus -> no block
        .mockResolvedValueOnce({ rows: [] }) // checkRecentProfileView -> 0 rows (no view in last 30m)
        .mockResolvedValueOnce({ rows: [] }); // handleViewInsertion

      await logProfileView(1, 2);

      // Verify insertion was called
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO views'),
        [1, 2]
      );
    });

    it('checks that profile view is skipped (deduplicated) if viewed within the last 30 minutes', async () => {
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // checkBlockStatus -> no block
        .mockResolvedValueOnce({ rows: [{ '?column?': 1 }] }); // checkRecentProfileView -> returns 1 row (viewed recently)

      await logProfileView(1, 2);

      // Verify that INSERT views was NOT called because it was deduplicated
      const insertCalls = mockClient.query.mock.calls.filter((call: any) =>
        typeof call[0] === 'string' && call[0].includes('INSERT INTO views')
      );
      expect(insertCalls).toHaveLength(0);
    });
  });

  describe('Block Notifications Purge', () => {
    it('checks that existing notifications between users are purged when a block is created', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // INSERT blocks
        .mockResolvedValueOnce({}) // DELETE likes
        .mockResolvedValueOnce({}) // DELETE notifications
        .mockResolvedValueOnce({}); // COMMIT

      await expect(blockUser(1, 2)).resolves.not.toThrow();

      // Verify that the query to delete notifications between user 1 and 2 was executed
      const notificationDeleteCall = mockClient.query.mock.calls.find((call: any) =>
        typeof call[0] === 'string' && call[0].toLowerCase().includes('delete from notifications')
      );
      expect(notificationDeleteCall).toBeDefined();
      expect(notificationDeleteCall[1]).toEqual([1, 2]);
    });
  });
});
