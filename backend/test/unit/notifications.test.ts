import { describe, it, expect, vi, beforeEach } from 'vitest';
import pool from '../../src/config/db';
import {
  getUserNotifications,
  markNotificationsAsRead,
  createNotification,
} from '../../src/modules/notifications/notifications.service';

vi.mock('../../src/config/db', () => ({
  default: {
    query: vi.fn(),
  },
}));

describe('Notification System', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getUserNotifications', () => {
    it('should return recent notifications for user', async () => {
      const mockNotifs = [
        { id: 1, user_id: 1, sender_id: 2, type: 'like', message: 'User 2 liked you', is_read: false, created_at: new Date() },
      ];
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: mockNotifs } as any);

      const notifs = await getUserNotifications(1);
      expect(notifs).toHaveLength(1);
      expect(notifs[0].type).toBe('like');
    });
  });

  describe('markNotificationsAsRead', () => {
    it('should update unread notifications to read', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({ rowCount: 2 } as any);

      await expect(markNotificationsAsRead(1)).resolves.not.toThrow();
    });
  });

  describe('createNotification', () => {
    it('should insert a new notification record', async () => {
      const newNotif = { id: 1, user_id: 1, sender_id: 2, type: 'match', message: 'It is a match!', is_read: false, created_at: new Date() };
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [newNotif] } as any);

      const created = await createNotification(1, 2, 'match', 'It is a match!');
      expect(created.type).toBe('match');
    });
  });
});
