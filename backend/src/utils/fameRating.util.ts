// src/utils/fameRating.util.ts
import pool from '../config/db';

// Pure function: easy to test, no DB dependency.
// Formula: Base 10 + Likes (x5) + Views (x1) + Matches (x10), capped 0-100.
export function computeFameRating(likesCount: number, viewsCount: number, matchesCount: number): number {
  const score = 10 + likesCount * 5 + viewsCount * 1 + matchesCount * 10;
  return Math.min(100, Math.max(0, score));
}

// Fetches counts from the DB, computes the score, and saves it.
export async function recalculateUserFameRating(userId: number): Promise<number> {
  const likesRes = await pool.query('SELECT COUNT(*) FROM likes WHERE liked_id = $1', [userId]);
  const viewsRes = await pool.query('SELECT COUNT(*) FROM views WHERE viewed_id = $1', [userId]);
  const matchesRes = await pool.query(
    `SELECT COUNT(*) FROM likes l1
     JOIN likes l2 ON l1.liker_id = l2.liked_id AND l1.liked_id = l2.liker_id
     WHERE l1.liker_id = $1`,
    [userId]
  );

  const likes = parseInt(likesRes.rows[0].count, 10);
  const views = parseInt(viewsRes.rows[0].count, 10);
  const matches = parseInt(matchesRes.rows[0].count, 10);

  const fameRating = computeFameRating(likes, views, matches);

  await pool.query('UPDATE profiles SET fame_rating = $1 WHERE user_id = $2', [fameRating, userId]);
  return fameRating;
}
