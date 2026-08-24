import pool from '../../config/db';
import { calculateDistanceKm } from '../../utils/distance.util';

export interface CandidateRow {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  is_online: boolean;
  gender: string;
  sexual_preference: string;
  biography: string;
  fame_rating: number;
  latitude: number;
  longitude: number;
  avatar_url: string | null;
  tags: string[];
}

export interface BrowsingCandidate extends CandidateRow {
  distance: number;
}

export interface BrowsingFilters {
  minAge?: string | number;
  maxAge?: string | number;
  minFame?: string | number;
  maxDistance?: string | number;
}

interface UserProfileCheckRow {
  gender: string | null;
  sexual_preference: string | null;
  biography: string | null;
  latitude: number | null;
  longitude: number | null;
  fame_rating: number;
  avatar_count: string;
}

export async function isProfileComplete(userId: number): Promise<boolean> {
  const result = await pool.query<UserProfileCheckRow>(
    `SELECT p.gender, p.sexual_preference, p.biography, p.latitude, p.longitude, p.fame_rating,
            (SELECT COUNT(*) FROM pictures pic WHERE pic.user_id = $1 AND pic.is_profile_picture = true) as avatar_count
     FROM profiles p
     WHERE p.user_id = $1`,
    [userId]
  );

  if (result.rows.length === 0) {
    return false;
  }

  const profile = result.rows[0];
  const avatarCount = parseInt(profile.avatar_count, 10);

  if (!profile.gender || !profile.sexual_preference || !profile.biography) {
    return false;
  }

  if (profile.latitude === null || profile.longitude === null) {
    return false;
  }

  if (isNaN(avatarCount) || avatarCount === 0) {
    return false;
  }

  return true;
}

export async function getBrowsingCandidates(
  userId: number,
  filters: BrowsingFilters = {}
): Promise<BrowsingCandidate[]> {
  const complete = await isProfileComplete(userId);
  if (!complete) {
    throw new Error('Profile incomplete. Please upload an avatar, fill in required fields, and set your location before browsing.');
  }

  const userRes = await pool.query<{
    gender: string;
    sexual_preference: string;
    latitude: number;
    longitude: number;
    fame_rating: number;
  }>(
    `SELECT p.gender, p.sexual_preference, p.latitude, p.longitude, p.fame_rating
     FROM profiles p WHERE p.user_id = $1`,
    [userId]
  );

  if (userRes.rows.length === 0) {
    throw new Error('Profile not found');
  }

  const currentUser = userRes.rows[0];

  let query = `
    SELECT u.id, u.username, u.first_name, u.last_name, p.is_online,
           p.gender, p.sexual_preference, p.biography, p.fame_rating,
           p.latitude, p.longitude,
           (SELECT url FROM pictures WHERE user_id = u.id AND is_profile_picture = TRUE LIMIT 1) as avatar_url,
           ARRAY(SELECT t.name FROM tags t JOIN profile_tags pt ON t.id = pt.tag_id WHERE pt.user_id = u.id) as tags
    FROM users u
    JOIN profiles p ON u.id = p.user_id
    WHERE u.id != $1
      AND p.latitude IS NOT NULL
      AND p.longitude IS NOT NULL
      AND u.id NOT IN (
        SELECT blocked_id FROM blocks WHERE blocker_id = $1
        UNION
        SELECT blocker_id FROM blocks WHERE blocked_id = $1
      )
  `;

  const params: (string | number)[] = [userId];

  if (filters.minFame) {
    params.push(Number(filters.minFame));
    query += ` AND p.fame_rating >= $${params.length}`;
  }

  const candidateRes = await pool.query<CandidateRow>(query, params);

  let maxDistance = 100;
  if (filters.maxDistance) {
    maxDistance = Number(filters.maxDistance);
  }

  return candidateRes.rows
    .map((candidate: CandidateRow): BrowsingCandidate => {
      const distance = calculateDistanceKm(
        currentUser.latitude,
        currentUser.longitude,
        candidate.latitude,
        candidate.longitude
      );
      return { ...candidate, distance };
    })
    .filter((candidate: BrowsingCandidate) => candidate.distance <= maxDistance);
}
