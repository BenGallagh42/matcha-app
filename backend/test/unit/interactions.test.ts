import { describe, it, expect, vi, beforeEach } from 'vitest';
import pool from '../../src/config/db';
import { likeUser, unlikeProfile, blockUser, reportUser, logProfileView } from '../../src/modules/interactions/interactions.service';

vi.mock('../../src/config/db', () => ({
  default: {
    connect: vi.fn(),
    query: vi.fn(),
  },
}));

describe('Interactions & Moderation System', () => {
  let mockClient: any;

  beforeEach(() => {
    vi.clearAllMocks();

    mockClient = {
      query: vi.fn(),
      release: vi.fn(),
    };

    vi.mocked(pool.connect).mockResolvedValue(mockClient as any);

    // Default mock implementation handles different query patterns cleanly
    vi.mocked(pool.query).mockImplementation(async (queryParam: any) => {
      const sql = JSON.stringify(queryParam).toLowerCase();

      if (sql.includes('blocks')) {
        return { rows: [], rowCount: 0 } as any; // No active blocks
      }
      if (sql.includes('pictures')) {
        return { rows: [{ id: 10, is_profile_picture: true }], rowCount: 1 } as any;
      }
      if (sql.includes('count')) {
        return { rows: [{ count: '0' }], rowCount: 1 } as any; // Fame rating query response
      }

      return { rows: [{ id: 1, count: '0' }], rowCount: 1 } as any;
    });
  });

  describe('likeUser', () => {
    it('should throw error if user tries to like their own profile', async () => {
      await expect(likeUser(1, 1)).rejects.toThrow('You cannot like your own profile');
    });

    it('should insert a like record successfully', async () => {
      mockClient.query
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({ rowCount: 1 })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({});

      const result = await likeUser(1, 2);
      expect(result).toEqual({ isMatch: false });
    });

    it('should detect a mutual match when reciprocal like exists', async () => {
      mockClient.query
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({ rowCount: 1 })
        .mockResolvedValueOnce({ rows: [{ liker_id: 2 }] })
        .mockResolvedValueOnce({});

      const result = await likeUser(1, 2);
      expect(result).toEqual({ isMatch: true });
    });
  });

  describe('unlikeProfile', () => {
    it('should remove the like entry from database', async () => {
      await expect(unlikeProfile(1, 2)).resolves.not.toThrow();
    });
  });

  describe('blockUser', () => {
    it('should insert a block entry successfully', async () => {
      await expect(blockUser(1, 2)).resolves.not.toThrow();
    });

    it('should throw error if attempting to block oneself', async () => {
      await expect(blockUser(1, 1)).rejects.toThrow('You cannot block yourself');
    });
  });

  describe('reportUser', () => {
    it('should insert a report entry with all 3 required query parameters', async () => {
      vi.mocked(pool.query).mockImplementation(async (queryParam: any, params?: any) => {
        const sql = JSON.stringify(queryParam).toLowerCase();
        if (sql.includes('reports')) {
          return { rows: [{ id: 1 }], rowCount: 1 } as any;
        }
        return { rows: [{ id: 1, count: '0' }], rowCount: 1 } as any;
      });

      const res = await reportUser(1, 2, 'Spam profile');
      expect(res).toEqual({ id: 1 });

      // S3 Fix Verification: Check pool.query was called with all 3 values ($1, $2, $3)
      const reportCall = vi.mocked(pool.query).mock.calls.find((call) =>
        String(call[0]).includes('reports')
      );
      expect(reportCall).toBeDefined();
      expect(reportCall![1]).toEqual([1, 2, 'Spam profile']);
    });

    it('should throw error if attempting to report oneself', async () => {
      await expect(reportUser(1, 1, 'Self report')).rejects.toThrow('You cannot report yourself');
    });
  });

  describe('logProfileView', () => {
    it('should log profile visit when viewing another user', async () => {
      await expect(logProfileView(1, 2)).resolves.not.toThrow();
    });

    it('should ignore self-views', async () => {
      await logProfileView(1, 1);
      expect(pool.query).not.toHaveBeenCalled();
    });
  });
});
