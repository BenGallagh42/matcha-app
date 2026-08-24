import { describe, it, expect, vi, beforeEach } from 'vitest';
import pool from '../../src/config/db';
import { getChatHistory, saveMessage, checkMutualMatch } from '../../src/modules/chat/chat.service';

vi.mock('../../src/config/db', () => ({
  default: {
    query: vi.fn(),
  },
}));

describe('Chat Gating & Mutual Match System', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('checkMutualMatch', () => {
    it('should return false if users have not mutually liked each other', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);

      const isMatched = await checkMutualMatch(1, 2);
      expect(isMatched).toBe(false);
    });

    it('should return true when mutual likes exist in database', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [{ id: 10 }] } as any);

      const isMatched = await checkMutualMatch(1, 2);
      expect(isMatched).toBe(true);
    });
  });

  describe('getChatHistory', () => {
    it('should throw an error when trying to fetch chat history of non-matched users', async () => {
      // Mutual match check returns empty
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);

      await expect(getChatHistory(1, 2)).rejects.toThrow('Chat restricted');
    });

    it('should return chat history and mark messages as read for mutual matches', async () => {
      const mockMessages = [
        { id: 1, sender_id: 2, receiver_id: 1, content: 'Hey!', is_read: false, created_at: new Date() },
      ];

      // Mutual match check succeeds
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [{ id: 10 }] } as any);
      // Fetch messages
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: mockMessages } as any);
      // Update read status
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);

      const history = await getChatHistory(1, 2);
      expect(history).toHaveLength(1);
      expect(history[0].content).toBe('Hey!');
    });
  });

  describe('saveMessage', () => {
    it('should throw an error when sending a message to a non-matched user', async () => {
      // Mutual match check returns empty
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);

      await expect(saveMessage(1, 2, 'Hello')).rejects.toThrow('Chat restricted');
    });

    it('should successfully save message for mutual matches', async () => {
      const savedMsg = { id: 1, sender_id: 1, receiver_id: 2, content: 'Hello', created_at: new Date() };

      // Mutual match check succeeds
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [{ id: 10 }] } as any);
      // Insert message
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [savedMsg] } as any);

      const msg = await saveMessage(1, 2, 'Hello');
      expect(msg.content).toBe('Hello');
      expect(msg.sender_id).toBe(1);
    });
  });
});
