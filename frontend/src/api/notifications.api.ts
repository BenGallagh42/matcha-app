/** Notification history and read state. Live delivery happens over the socket. */

import { api } from './client';
import type { MessageResponse, Notification, WireNotification } from '@/types/ui.types';

/** Notifications arrive snake_case, both from REST and inside the socket frame. */
export function toNotification(row: WireNotification): Notification {
  return {
    id: row.id,
    userId: row.user_id,
    senderId: row.sender_id,
    type: row.type,
    message: row.message,
    isRead: row.is_read,
    createdAt: row.created_at,
  };
}

/**
 * The 50 most recent notifications, newest first.
 *
 * Only covers likes, matches, unlikes and profile views — receiving a message
 * does not create a notification row, so the message badge is driven by the
 * conversation unread counts instead.
 */
export function getNotifications(signal?: AbortSignal): Promise<Notification[]> {
  return api
    .get<WireNotification[]>('/api/notifications', undefined, signal)
    .then((rows) => rows.map(toNotification));
}

/** Marks every notification read. There is no per-notification endpoint. */
export function markAllRead(): Promise<MessageResponse> {
  return api.patch<MessageResponse>('/api/notifications/read');
}

/** Unread count for the header badge. */
export function countUnread(notifications: Notification[]): number {
  return notifications.filter((notification) => !notification.isRead).length;
}
