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
    vi.mocked(pool.query).mockResolvedValueOnce({
      rows: [
        {
          matchUserId: 2,
          matchUsername: 'bob',
          matchFirstName: 'Bob',
          matchLastName: 'Smith',
          avatarUrl: 'http://example.com/bob.jpg',
          lastMessage: 'Hey there!',
          lastMessageCreatedAt: new Date('2026-08-29T10:00:00.000Z'),
          unreadCount: 3,
        },
      ],
    } as any);

    const conversations = await getUserConversations(1);
    expect(conversations).toHaveLength(1);
    expect(conversations[0].matchUsername).toBe('bob');
    expect(conversations[0].lastMessage).toBe('Hey there!');
    expect(conversations[0].lastMessageCreatedAt).toBe('2026-08-29T10:00:00.000Z');
    expect(conversations[0].unreadCount).toBe(3);
  });

  it('should query mutual matches strictly by liker_id to prevent duplicate rows', async () => {
    vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);

    await getUserConversations(1);

    const queryArg = vi.mocked(pool.query).mock.calls[0][0] as string;
    expect(queryArg).toContain('WHERE l1.liker_id = $1');
    expect(queryArg).not.toContain('OR l1.liked_id = $1');
    expect(queryArg).not.toContain('created_at::text');
  });
});
