import { describe, it, expect, vi, beforeEach } from 'vitest';
import pool from '../../src/config/db';
import { createNotification } from '../../src/modules/notifications/notifications.service';
import * as chatGatewayModule from '../../src/modules/chat/chat.gateway';

vi.mock('../../src/config/db', () => ({
  default: {
    query: vi.fn(),
  },
}));

describe('Real-Time WebSocket Notifications', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should attempt to send WebSocket notification if gateway instance exists', async () => {
    const mockSendNotification = vi.fn();
    vi.spyOn(chatGatewayModule, 'getChatGateway').mockReturnValue({
      sendNotification: mockSendNotification,
    } as any);

    vi.mocked(pool.query).mockResolvedValueOnce({
      rows: [
        {
          id: 10,
          user_id: 2,
          sender_id: 1,
          type: 'like',
          message: 'Someone liked your profile',
          is_read: false,
          created_at: new Date(),
        },
      ],
    } as any);

    const notification = await createNotification(2, 1, 'like', 'Someone liked your profile');
    expect(notification.id).toBe(10);
    expect(mockSendNotification).toHaveBeenCalledWith(2, notification);
  });
});
