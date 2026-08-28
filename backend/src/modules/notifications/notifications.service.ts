import pool from '../../config/db';
import { getChatGateway } from '../chat/chat.gateway';

export interface NotificationRow {
  id: number;
  user_id: number;
  type: string;
  sender_id: number;
  message: string;
  is_read: boolean;
  created_at: Date;
}

export async function getUserNotifications(userId: number): Promise<NotificationRow[]> {
  const result = await pool.query<NotificationRow>(
    `SELECT id, user_id, type, sender_id, message, is_read, created_at
     FROM notifications
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT 50`,
    [userId]
  );
  return result.rows;
}

export async function markNotificationsAsRead(userId: number): Promise<void> {
  await pool.query(
    `UPDATE notifications
     SET is_read = true
     WHERE user_id = $1 AND is_read = false`,
    [userId]
  );
}

export async function createNotification(
  userId: number,
  senderId: number,
  type: string,
  message: string
): Promise<NotificationRow> {
  const result = await pool.query<NotificationRow>(
    `INSERT INTO notifications (user_id, sender_id, type, message)
     VALUES ($1, $2, $3, $4)
     RETURNING id, user_id, type, sender_id, message, is_read, created_at`,
    [userId, senderId, type, message]
  );

  const notification = result.rows[0];
  const gateway = getChatGateway();
  if (gateway) {
    gateway.sendNotification(userId, notification);
  }

  return notification;
}
