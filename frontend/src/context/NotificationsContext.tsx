/**
 * Unread state for the whole app.
 *
 * The subject requires both of these to be visible **from any page**, which is
 * why they live above the router rather than on a page:
 *
 *   IV.6 - "users must be able to see, from any page, when they receive a new message"
 *   IV.7 - "users must be able to see, from any page, when they have unread notifications"
 *
 * Two separate counts, because they come from different places. Notifications are
 * their own table; unread messages are the sum of `unreadCount` across
 * conversations. A message does raise a notification too, but the conversation
 * count is the one the Messages badge should follow - it clears when the thread
 * is opened, which a notification does not.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import * as notificationsApi from '@/api/notifications.api';
import * as chatApi from '@/api/chat.api';
import { useAuth } from '@/context/AuthContext';
import { useSocketFrame } from '@/context/SocketContext';
import type { Notification } from '@/types/ui.types';

interface NotificationsContextValue {
  notifications: Notification[];
  unreadNotifications: number;
  unreadMessages: number;
  /** Specific description of the last failure, or null. */
  error: string | null;
  /** Marks everything read. The API has no per-notification endpoint. */
  markAllRead: () => Promise<void>;
  refreshMessageCount: () => Promise<void>;
}

const NotificationsContext = createContext<NotificationsContextValue | null>(null);

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const refreshMessageCount = useCallback(async () => {
    try {
      const conversations = await chatApi.getConversations();
      setUnreadMessages(chatApi.countUnread(conversations));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'The unread message count could not be refreshed.'
      );
    }
  }, []);

  const load = useCallback(async () => {
    try {
      setNotifications(await notificationsApi.getNotifications());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Notifications could not be loaded.');
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setNotifications([]);
      setUnreadMessages(0);
      setError(null);
      return;
    }
    void load();
    void refreshMessageCount();
  }, [isAuthenticated, load, refreshMessageCount]);

  // Live arrivals. The 10-second ceiling the subject sets is met by the socket
  // pushing these, not by polling.
  useSocketFrame('notification:received', (frame) => {
    const incoming = notificationsApi.toNotification(frame.notification);
    setNotifications((current) =>
      current.some((item) => item.id === incoming.id) ? current : [incoming, ...current]
    );
    // A message notification also moves the conversation unread count.
    if (incoming.type === 'message') void refreshMessageCount();
  });

  // A delivered message may arrive without its notification, so the count is
  // refreshed on the message frame too rather than trusting one path.
  useSocketFrame('chat_message', () => {
    void refreshMessageCount();
  });

  const markAllRead = useCallback(async () => {
    // Flip locally first: the badge should clear the moment the panel opens,
    // not a round trip later.
    setNotifications((current) => current.map((item) => ({ ...item, isRead: true })));
    try {
      await notificationsApi.markAllRead();
    } catch (err) {
      // Put it back rather than silently pretending they were read.
      await load();
      setError(err instanceof Error ? err.message : 'Notifications could not be marked as read.');
    }
  }, [load]);

  const value = useMemo<NotificationsContextValue>(
    () => ({
      notifications,
      unreadNotifications: notifications.filter((item) => !item.isRead).length,
      unreadMessages,
      error,
      markAllRead,
      refreshMessageCount,
    }),
    [notifications, unreadMessages, error, markAllRead, refreshMessageCount]
  );

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications(): NotificationsContextValue {
  const context = useContext(NotificationsContext);
  if (!context) {
    throw new Error('useNotifications must be used inside a <NotificationsProvider>');
  }
  return context;
}
