import pool from '../../config/db';
import { createNotification } from '../notifications/notifications.service';
import { recalculateUserFameRating } from '../../utils/fameRating.util';

export interface InteractionUserSummary {
  userId: number;
  username: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  timestamp: Date;
}

export async function likeUser(likerId: number, likedId: number): Promise<{ isMatch: boolean }> {
  if (likerId === likedId) {
    throw new Error('You cannot like your own profile');
  }

  const blockCheck = await pool.query(
    `SELECT 1 FROM blocks WHERE (blocker_id = $1 AND blocked_id = $2) OR (blocker_id = $2 AND blocked_id = $1)`,
    [likerId, likedId]
  );
  if (blockCheck.rows.length > 0) {
    throw new Error('Cannot perform this action due to an active block');
  }

  const avatarRes = await pool.query('SELECT id FROM pictures WHERE user_id = $1 AND is_profile_picture = TRUE', [likerId]);
  if (avatarRes.rows.length === 0) {
    throw new Error('You must upload a profile picture before liking users');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(
      `INSERT INTO likes (liker_id, liked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [likerId, likedId]
    );

    const reciprocalRes = await client.query(
      `SELECT liker_id FROM likes WHERE liker_id = $1 AND liked_id = $2`,
      [likedId, likerId]
    );

    const isMatch = reciprocalRes.rows.length > 0;
    await client.query('COMMIT');

    await createNotification(likedId, likerId, isMatch ? 'match' : 'like', isMatch ? 'You have a new mutual match!' : 'Someone liked your profile');
    if (isMatch) {
      await createNotification(likerId, likedId, 'match', 'You have a new mutual match!');
    }

    await recalculateUserFameRating(likedId);
    return { isMatch };
  } catch (err: unknown) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function unlikeUser(likerId: number, likedId: number): Promise<void> {
  if (likerId === likedId) {
    throw new Error('You cannot unlike yourself');
  }

  const result = await pool.query(
    `DELETE FROM likes WHERE liker_id = $1 AND liked_id = $2`,
    [likerId, likedId]
  );

  if (result.rowCount && result.rowCount > 0) {
    const blockCheck = await pool.query(
      `SELECT 1 FROM blocks WHERE (blocker_id = $1 AND blocked_id = $2) OR (blocker_id = $2 AND blocked_id = $1)`,
      [likerId, likedId]
    );
    if (blockCheck.rows.length === 0) {
      await createNotification(likedId, likerId, 'unlike', 'A user unliked your profile');
    }
    await recalculateUserFameRating(likedId);
  }
}
export const unlikeProfile = unlikeUser;


async function checkBlockStatus(viewerId: number, viewedId: number): Promise<boolean> {
  const blockCheck = await pool.query(
    `SELECT 1 FROM blocks WHERE (blocker_id = $1 AND blocked_id = $2) OR (blocker_id = $2 AND blocked_id = $1)`,
    [viewerId, viewedId]
  );
  return blockCheck.rows.length > 0;
}

async function checkRecentProfileView(client: any, viewerId: number, viewedId: number): Promise<boolean> {
  const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000);
  const recentViewRes = await client.query(
    `SELECT 1 FROM views
     WHERE viewer_id = $1 AND viewed_id = $2 AND created_at >= $3
     LIMIT 1`,
    [viewerId, viewedId, thirtyMinutesAgo]
  );
  return recentViewRes.rows.length > 0;
}

async function handleViewInsertion(client: any, viewerId: number, viewedId: number): Promise<void> {
  await client.query(
    `INSERT INTO views (viewer_id, viewed_id) VALUES ($1, $2)`,
    [viewerId, viewedId]
  );
}

async function handleViewNotification(viewedId: number, viewerId: number): Promise<void> {
  await createNotification(viewedId, viewerId, 'view', 'Someone viewed your profile');
}

async function handleFameRecalculation(viewedId: number): Promise<void> {
  await recalculateUserFameRating(viewedId);
}

export async function logProfileView(viewerId: number, viewedId: number): Promise<void> {
  if (viewerId === viewedId) {
    return;
  }

  const isBlocked = await checkBlockStatus(viewerId, viewedId);
  if (isBlocked) {
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Check for a recent view
    const isRecentView = await checkRecentProfileView(client, viewerId, viewedId);
    if (isRecentView) {
      await client.query('COMMIT');
      return;
    }

    // Insert new view record
    await handleViewInsertion(client, viewerId, viewedId);
    await client.query('COMMIT');

    // Dispatch notification and update fame safely
    await handleViewNotification(viewedId, viewerId);
    await handleFameRecalculation(viewedId);
  } catch (err: unknown) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function reportUser(
  reporterId: number,
  reportedId: number,
  reason: string = 'Inappropriate behavior'
): Promise<{ id: number }> {
  if (reporterId === reportedId) {
    throw new Error('You cannot report yourself');
  }

  try {
    const result = await pool.query<{ id: number }>(
      `INSERT INTO reports (reporter_id, reported_id, reason) VALUES ($1, $2, $3) RETURNING id`,
      [reporterId, reportedId, reason]
    );
    return result.rows[0];
  } catch (err: any) {
    if (err.code === '23505') {
      throw new Error('You have already reported this user');
    }
    throw err;
  }
}

export async function blockUser(blockerId: number, blockedId: number): Promise<void> {
  if (blockerId === blockedId) {
    throw new Error('You cannot block yourself');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Insert block record
    await client.query(
      `INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [blockerId, blockedId]
    );

    // 2. Remove any existing mutual likes
    await client.query(
      `DELETE FROM likes WHERE (liker_id = $1 AND liked_id = $2) OR (liker_id = $2 AND liked_id = $1)`,
      [blockerId, blockedId]
    );

    // 3. Purge existing notifications between them so stale alerts don't outlive the block
    await client.query(
      `DELETE FROM notifications
       WHERE (user_id = $1 AND sender_id = $2) OR (user_id = $2 AND sender_id = $1)`,
      [blockerId, blockedId]
    );

    await client.query('COMMIT');
  } catch (err: unknown) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function unblockUser(blockerId: number, blockedId: number): Promise<void> {
  if (blockerId === blockedId) {
    throw new Error('You cannot unblock yourself');
  }

  await pool.query(
    `DELETE FROM blocks WHERE blocker_id = $1 AND blocked_id = $2`,
    [blockerId, blockedId]
  );
}

export async function getBlockedUsers(userId: number): Promise<InteractionUserSummary[]> {
  const result = await pool.query(
    `SELECT u.id as user_id, u.username, u.first_name, u.last_name, b.created_at as timestamp,
            (SELECT url FROM pictures WHERE user_id = u.id AND is_profile_picture = TRUE LIMIT 1) as avatar_url
     FROM blocks b
     JOIN users u ON b.blocked_id = u.id
     WHERE b.blocker_id = $1
     ORDER BY b.created_at DESC`,
    [userId]
  );

  return result.rows.map((row) => ({
    userId: row.user_id,
    username: row.username,
    firstName: row.first_name,
    lastName: row.last_name,
    avatarUrl: row.avatar_url,
    timestamp: row.timestamp,
  }));
}
