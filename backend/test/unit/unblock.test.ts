import { describe, it, expect, vi, beforeEach } from 'vitest';
import pool from '../../src/config/db';
import { unblockUser, getBlockedUsers } from '../../src/modules/interactions/interactions.service';

vi.mock('../../src/config/db', () => ({
  default: {
    connect: vi.fn(),
    query: vi.fn(),
  },
}));

describe('Interactions - Unblock & Block List System', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('unblockUser', () => {
    it('should throw an error if attempting to unblock oneself', async () => {
      await expect(unblockUser(1, 1)).rejects.toThrow('You cannot unblock yourself');
    });

    it('should delete block entry from database when unblocking a user', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({ rowCount: 1 } as any);

      await expect(unblockUser(1, 2)).resolves.not.toThrow();
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM blocks'),
        [1, 2]
      );
    });
  });

  describe('getBlockedUsers', () => {
    it('should return a list of blocked users formatted as InteractionUserSummary', async () => {
      const mockDbRows = [
        {
          user_id: 2,
          username: 'blocked_user1',
          first_name: 'John',
          last_name: 'Doe',
          timestamp: new Date(),
          avatar_url: '/uploads/avatar1.jpg',
        },
      ];

      vi.mocked(pool.query).mockResolvedValueOnce({ rows: mockDbRows } as any);

      const result = await getBlockedUsers(1);

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        userId: 2,
        username: 'blocked_user1',
        firstName: 'John',
        lastName: 'Doe',
        avatarUrl: '/uploads/avatar1.jpg',
        timestamp: mockDbRows[0].timestamp,
      });
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('WHERE b.blocker_id = $1'),
        [1]
      );
    });
  });
});
