import { describe, it, expect, vi, beforeEach } from 'vitest';
import pool from '../../src/config/db';
import { getUserConversations } from '../../src/modules/chat/chat.service';

vi.mock('../../src/config/db', () => ({
  default: {
    query: vi.fn(),
  },
}));

describe('Chat Conversations & Inbox', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return active mutual match conversations with last message and unread count', async () => {
    // 1. Mutual matches query
    vi.mocked(pool.query).mockResolvedValueOnce({
      rows: [
        {
          id: 2,
          username: 'bob',
          first_name: 'Bob',
          last_name: 'Smith',
          avatar_url: 'http://example.com/bob.jpg',
        },
      ],
    } as any);

    // 2. Last message query
    vi.mocked(pool.query).mockResolvedValueOnce({
      rows: [{ content: 'Hey there!', created_at: new Date() }],
    } as any);

    // 3. Unread count query
    vi.mocked(pool.query).mockResolvedValueOnce({
      rows: [{ count: '3' }],
    } as any);

    const conversations = await getUserConversations(1);
    expect(conversations).toHaveLength(1);
    expect(conversations[0].matchUsername).toBe('bob');
    expect(conversations[0].lastMessage).toBe('Hey there!');
    expect(conversations[0].unreadCount).toBe(3);
  });
});
