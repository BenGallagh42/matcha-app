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
  fame_rating: number | string;
  latitude: number | string;
  longitude: number | string;
  birthdate: string | null;
  age: number | null;
  avatar_url: string | null;
  tags: string[];
  common_tags_count: number;
}

export interface BrowsingCandidate {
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
  birthdate: string | null;
  age: number | null;
  avatar_url: string | null;
  tags: string[];
  common_tags_count: number;
  distance: number;
}

export interface BrowsingFilters {
  minAge?: string | number;
  maxAge?: string | number;
  minFame?: string | number;
  maxFame?: string | number;
  maxDistance?: string | number;
  tags?: string | string[];
  sortBy?: 'age' | 'distance' | 'fame' | 'commonTags';
  order?: 'asc' | 'desc';
}

interface UserProfileCheckRow {
  gender: string | null;
  sexual_preference: string | null;
  biography: string | null;
  latitude: number | string | null;
  longitude: number | string | null;
  fame_rating: number | string;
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
    latitude: number | string;
    longitude: number | string;
    fame_rating: number | string;
  }>(
    `SELECT p.gender, p.sexual_preference, p.latitude, p.longitude, p.fame_rating
     FROM profiles p WHERE p.user_id = $1`,
    [userId]
  );

  if (userRes.rows.length === 0) {
    throw new Error('Profile not found');
  }

  const currentUserRow = userRes.rows[0];
  const currentUser = {
    ...currentUserRow,
    latitude: parseFloat(String(currentUserRow.latitude)),
    longitude: parseFloat(String(currentUserRow.longitude)),
    fame_rating: parseFloat(String(currentUserRow.fame_rating))
  };

  let query = `
    SELECT u.id, u.username, u.first_name, u.last_name, p.is_online,
           p.gender, COALESCE(p.sexual_preference, 'bisexual') as sexual_preference,
           p.biography, p.fame_rating, p.latitude, p.longitude, p.birthdate,
           EXTRACT(YEAR FROM AGE(NOW(), p.birthdate))::int as age,
           (SELECT url FROM pictures WHERE user_id = u.id AND is_profile_picture = TRUE LIMIT 1) as avatar_url,
           ARRAY(SELECT t.name FROM tags t JOIN profile_tags pt ON t.id = pt.tag_id WHERE pt.user_id = u.id) as tags,
           (
             SELECT COUNT(*)::int
             FROM profile_tags pt1
             JOIN profile_tags pt2 ON pt1.tag_id = pt2.tag_id
             WHERE pt1.user_id = $1 AND pt2.user_id = u.id
           ) as common_tags_count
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

  const params: (string | number | string[])[] = [userId];

  // Apply Two-Way Orientation Matching
  query += `
    AND (
      CASE
        WHEN $2 = 'male' THEN p.gender = 'male'
        WHEN $2 = 'female' THEN p.gender = 'female'
        ELSE TRUE
      END
    )
    AND (
      CASE
        WHEN COALESCE(p.sexual_preference, 'bisexual') = 'male' THEN $3 = 'male'
        WHEN COALESCE(p.sexual_preference, 'bisexual') = 'female' THEN $3 = 'female'
        ELSE TRUE
      END
    )
  `;
  params.push(
    currentUser.sexual_preference === 'male' ? 'male' : currentUser.sexual_preference === 'female' ? 'female' : 'bisexual',
    currentUser.gender || 'other'
  );

  // Age Filtering
  if (filters.minAge) {
    params.push(Number(filters.minAge));
    query += ` AND EXTRACT(YEAR FROM AGE(NOW(), p.birthdate)) >= $${params.length}`;
  }
  if (filters.maxAge) {
    params.push(Number(filters.maxAge));
    query += ` AND EXTRACT(YEAR FROM AGE(NOW(), p.birthdate)) <= $${params.length}`;
  }

  // Fame Rating Filtering
  if (filters.minFame) {
    params.push(Number(filters.minFame));
    query += ` AND p.fame_rating >= $${params.length}`;
  }
  if (filters.maxFame) {
    params.push(Number(filters.maxFame));
    query += ` AND p.fame_rating <= $${params.length}`;
  }

  // Tag Filtering
  if (filters.tags) {
    const filterTags = Array.isArray(filters.tags)
      ? filters.tags
      : (filters.tags as string).split(',').map((t) => t.trim());
    if (filterTags.length > 0) {
      params.push(filterTags);
      query += ` AND EXISTS (
        SELECT 1 FROM profile_tags pt
        JOIN tags t ON pt.tag_id = t.id
        WHERE pt.user_id = u.id AND t.name = ANY($${params.length})
      )`;
    }
  }

  const candidateRes = await pool.query<CandidateRow>(query, params);

  let maxDistance = 1000;
  if (filters.maxDistance) {
    maxDistance = Number(filters.maxDistance);
  }

  let candidates = candidateRes.rows
    .map((candidate: CandidateRow): BrowsingCandidate => {
      const parsedLat = parseFloat(String(candidate.latitude));
      const parsedLng = parseFloat(String(candidate.longitude));
      const parsedFame = parseFloat(String(candidate.fame_rating));

      const distance = calculateDistanceKm(
        currentUser.latitude,
        currentUser.longitude,
        parsedLat,
        parsedLng
      );

      return {
        ...candidate,
        latitude: parsedLat,
        longitude: parsedLng,
        fame_rating: parsedFame,
        distance
      };
    })
    .filter((candidate: BrowsingCandidate) => candidate.distance <= maxDistance);

  // Sorting Logic
  const sortBy = filters.sortBy || 'distance';
  const order = filters.order === 'desc' ? -1 : 1;

  candidates.sort((a, b) => {
    if (sortBy === 'age') {
      return ((a.age || 0) - (b.age || 0)) * order;
    }
    if (sortBy === 'fame') {
      return (a.fame_rating - b.fame_rating) * order;
    }
    if (sortBy === 'commonTags') {
      return (a.common_tags_count - b.common_tags_count) * order;
    }
    // Default: distance
    return (a.distance - b.distance) * order;
  });

  return candidates;
}

export async function searchBrowsingCandidates(
  userId: number,
  filters: BrowsingFilters = {}
): Promise<BrowsingCandidate[]> {
  return getBrowsingCandidates(userId, filters);
}
