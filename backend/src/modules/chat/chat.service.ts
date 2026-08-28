import pool from '../../config/db';

export interface MessageRow {
  id: number;
  sender_id: number;
  receiver_id: number;
  content: string;
  is_read?: boolean;
  created_at: Date;
}

export async function checkMutualMatch(userId1: number, userId2: number): Promise<boolean> {
  const result = await pool.query<{ liker_id: number }>(
    `SELECT liker_id FROM likes WHERE liker_id = $1 AND liked_id = $2
     AND EXISTS (SELECT 1 FROM likes WHERE liker_id = $2 AND liked_id = $1)`,
    [userId1, userId2]
  );
  return result.rows.length > 0;
}

export async function getChatHistory(userId: number, otherUserId: number): Promise<MessageRow[]> {
  const isMatched = await checkMutualMatch(userId, otherUserId);
  if (!isMatched) {
    throw new Error('Chat restricted: You can only view messages with mutual matches.');
  }

  const result = await pool.query<MessageRow>(
    `SELECT id, sender_id, receiver_id, content, is_read, created_at
     FROM messages
     WHERE (sender_id = $1 AND receiver_id = $2)
        OR (sender_id = $2 AND receiver_id = $1)
     ORDER BY created_at ASC`,
    [userId, otherUserId]
  );

  await pool.query(
    `UPDATE messages SET is_read = TRUE WHERE sender_id = $1 AND receiver_id = $2 AND is_read = FALSE`,
    [otherUserId, userId]
  );

  return result.rows;
}

export async function saveMessage(senderId: number, receiverId: number, content: string): Promise<MessageRow> {
  const isMatched = await checkMutualMatch(senderId, receiverId);
  if (!isMatched) {
    throw new Error('Chat restricted: You can only message mutual matches.');
  }

  const result = await pool.query<MessageRow>(
    `INSERT INTO messages (sender_id, receiver_id, content)
     VALUES ($1, $2, $3)
     RETURNING id, sender_id, receiver_id, content, created_at`,
    [senderId, receiverId, content]
  );
  return result.rows[0];
}

export async function updateUserOnlineStatus(userId: number, isOnline: boolean): Promise<void> {
  await pool.query(
    `UPDATE profiles SET is_online = $1, last_seen = CURRENT_TIMESTAMP WHERE user_id = $2`,
    [isOnline, userId]
  );
}

export interface ConversationSummary {
  matchUserId: number;
  matchUsername: string;
  matchFirstName: string;
  matchLastName: string;
  avatarUrl: string | null;
  lastMessage: string | null;
  lastMessageCreatedAt: Date | null;
  unreadCount: number;
}

export async function getUserConversations(userId: number): Promise<ConversationSummary[]> {
  const matchesRes = await pool.query(
    `SELECT u.id, u.username, u.first_name, u.last_name,
            (SELECT url FROM pictures WHERE user_id = u.id AND is_profile_picture = TRUE LIMIT 1) as avatar_url
     FROM likes l1
     JOIN likes l2 ON l1.liker_id = l2.liked_id AND l1.liked_id = l2.liker_id
     JOIN users u ON u.id = CASE WHEN l1.liker_id = $1 THEN l1.liked_id ELSE l1.liker_id END
     WHERE l1.liker_id = $1`,
    [userId]
  );

  const conversations: ConversationSummary[] = [];

  for (const match of matchesRes.rows) {
    const msgRes = await pool.query(
      `SELECT content, created_at FROM messages
       WHERE (sender_id = $1 AND receiver_id = $2) OR (sender_id = $2 AND receiver_id = $1)
       ORDER BY created_at DESC LIMIT 1`,
      [userId, match.id]
    );

    const unreadRes = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text as count FROM messages
       WHERE sender_id = $2 AND receiver_id = $1 AND is_read = FALSE`,
      [userId, match.id]
    );

    conversations.push({
      matchUserId: match.id,
      matchUsername: match.username,
      matchFirstName: match.first_name,
      matchLastName: match.last_name,
      avatarUrl: match.avatar_url,
      lastMessage: msgRes.rows[0]?.content || null,
      lastMessageCreatedAt: msgRes.rows[0]?.created_at || null,
      unreadCount: parseInt(unreadRes.rows[0]?.count || '0', 10),
    });
  }

  return conversations;
}
