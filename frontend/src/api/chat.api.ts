/**
 * Chat history and the conversation list.
 *
 * Sending a message is NOT here — there is no REST endpoint for it. Messages go
 * out over the WebSocket as a `chat_message` frame; see SocketContext.
 */

import { api } from './client';
import type { ConversationSummary, Message, WireMessage } from '@/types/ui.types';

/**
 * Messages arrive snake_case. `is_read` is missing on the WebSocket frame that
 * echoes a freshly sent message, so it defaults to false — a message nobody has
 * opened yet is genuinely unread.
 */
export function toMessage(row: WireMessage): Message {
  return {
    id: row.id,
    senderId: row.sender_id,
    receiverId: row.receiver_id,
    content: row.content,
    isRead: row.is_read ?? false,
    createdAt: row.created_at,
  };
}

/**
 * Full thread with one match, oldest first.
 *
 * Side effect: this marks their messages to us as read server-side, so calling it
 * clears that conversation's unread count.
 *
 * Throws 400 "Chat restricted..." if the two are not a mutual match.
 */
export function getChatHistory(userId: number, signal?: AbortSignal): Promise<Message[]> {
  return api
    .get<WireMessage[]>(`/api/chat/history/${userId}`, undefined, signal)
    .then((rows) => rows.map(toMessage));
}

/**
 * Every mutual match with its last message and unread count.
 *
 * The backend returns these in match order, not by recency, so they're sorted
 * here — most recent conversation first, matches with no messages last.
 */
export function getConversations(signal?: AbortSignal): Promise<ConversationSummary[]> {
  return api
    .get<ConversationSummary[]>('/api/chat/conversations', undefined, signal)
    .then((conversations) =>
      // Every mutual match currently arrives twice: the backend's CTE matches a
      // like row from either direction and has no DISTINCT. Keeping the first of
      // each id stops React seeing duplicate keys and the user seeing the same
      // conversation listed twice. Raised in docs/todo_backend.md; this filter
      // stays harmless once it is fixed.
      [...new Map(conversations.map((item) => [item.matchUserId, item])).values()].sort((a, b) => {
        if (!a.lastMessageCreatedAt && !b.lastMessageCreatedAt) return 0;
        if (!a.lastMessageCreatedAt) return 1;
        if (!b.lastMessageCreatedAt) return -1;
        // ISO 8601 strings compare correctly as plain strings.
        return b.lastMessageCreatedAt.localeCompare(a.lastMessageCreatedAt);
      })
    );
}

/** Total unread messages across all conversations, for the header badge. */
export function countUnread(conversations: ConversationSummary[]): number {
  return conversations.reduce((total, conversation) => total + conversation.unreadCount, 0);
}
