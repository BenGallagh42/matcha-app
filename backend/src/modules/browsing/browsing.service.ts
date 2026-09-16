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
  birthdate: string | null;
  age: number | null;
  avatar_url: string | null;
  tags: string[];
  common_tags_count: number;
  distance: number;
  matchScore?: number;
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
  limit?: string | number;
  offset?: string | number;
}

export interface PaginatedBrowsingResult {
  data: BrowsingCandidate[];
  total: number;
  limit: number;
  offset: number;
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

// handles calculating the composite recommendation match score for a candidate
export function calculateMatchScore(candidate: {
  distance: number;
  common_tags_count: number;
  fame_rating: number;
}): number {

  const distanceScore = Math.max(0, 100 * Math.exp(-candidate.distance / 25));
  const tagScore = Math.min(100, candidate.common_tags_count * 25);
  const fameScore = Math.min(100, Math.max(0, candidate.fame_rating));

  const WEIGHT_DISTANCE = 0.45;
  const WEIGHT_TAGS = 0.35;
  const WEIGHT_FAME = 0.20;

  return (
    distanceScore * WEIGHT_DISTANCE +
    tagScore * WEIGHT_TAGS +
    fameScore * WEIGHT_FAME
  );
}

// handles verifying if a user profile is complete enough for discovery browsing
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

// handles fetching, filtering, sorting, and paginating discovery candidates for the user
export async function getBrowsingCandidates(
  userId: number,
  filters: BrowsingFilters = {}
): Promise<PaginatedBrowsingResult> {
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
             FROM profile_tags
             WHERE user_id = u.id
               AND tag_id IN (SELECT tag_id FROM profile_tags WHERE user_id = $1)
           ) as common_tags_count
    FROM users u
    JOIN profiles p ON u.id = p.user_id
    WHERE u.id != $1
      AND p.latitude IS NOT NULL
      AND p.longitude IS NOT NULL
      AND EXISTS (SELECT 1 FROM pictures WHERE user_id = u.id AND is_profile_picture = TRUE)
      AND u.id NOT IN (
        SELECT blocked_id FROM blocks WHERE blocker_id = $1
        UNION
        SELECT blocker_id FROM blocks WHERE blocked_id = $1
      )
  `;

  const params: (string | number | string[])[] = [userId];

  // handles two-way orientation and preference matching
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

  // handles optional age range filtering
  if (filters.minAge) {
    params.push(Number(filters.minAge));
    query += ` AND EXTRACT(YEAR FROM AGE(NOW(), p.birthdate)) >= $${params.length}`;
  }
  if (filters.maxAge) {
    params.push(Number(filters.maxAge));
    query += ` AND EXTRACT(YEAR FROM AGE(NOW(), p.birthdate)) <= $${params.length}`;
  }

  // handles optional fame rating filtering
  if (filters.minFame) {
    params.push(Number(filters.minFame));
    query += ` AND p.fame_rating >= $${params.length}`;
  }
  if (filters.maxFame) {
    params.push(Number(filters.maxFame));
    query += ` AND p.fame_rating <= $${params.length}`;
  }

  // handles optional tag criteria filtering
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

  // handles mapping raw rows to candidates, computing distance and match score
  let candidates = candidateRes.rows
    .map((candidate: CandidateRow): BrowsingCandidate => {
      const parsedLat = parseFloat(String(candidate.latitude));
      const parsedLng = parseFloat(String(candidate.longitude));
      const parsedFame = parseFloat(String(candidate.fame_rating));

      const rawDistance = calculateDistanceKm(
        currentUser.latitude,
        currentUser.longitude,
        parsedLat,
        parsedLng
      );

      const matchScore = calculateMatchScore({
        distance: rawDistance,
        common_tags_count: candidate.common_tags_count,
        fame_rating: parsedFame,
      });

      const distance = Math.round(rawDistance * 10) / 10;

      const { latitude: _lat, longitude: _lng, ...rest } = candidate;
      return {
        ...rest,
        fame_rating: parsedFame,
        distance,
        matchScore,
      };
    })
    .filter((candidate: BrowsingCandidate) => candidate.distance <= maxDistance);

  // handles candidate sorting logic based on filters or default match score
  if (filters.sortBy) {
    const order = filters.order === 'desc' ? -1 : 1;
    candidates.sort((a, b) => {
      if (filters.sortBy === 'age') {
        return ((a.age || 0) - (b.age || 0)) * order;
      }
      if (filters.sortBy === 'fame') {
        return (a.fame_rating - b.fame_rating) * order;
      }
      if (filters.sortBy === 'commonTags') {
        return (a.common_tags_count - b.common_tags_count) * order;
      }
      return (a.distance - b.distance) * order;
    });
  } else {
    // handles sorting by multi-criteria match score descending by default
    candidates.sort((a, b) => (b.matchScore || 0) - (a.matchScore || 0));
  }

  // handles server-side pagination slicing
  const total = candidates.length;
  const limit = filters.limit !== undefined ? Number(filters.limit) : 20;
  const offset = filters.offset !== undefined ? Number(filters.offset) : 0;
  const paginatedData = candidates.slice(offset, offset + limit);

  return {
    data: paginatedData,
    total,
    limit,
    offset,
  };
}

// handles proxying search browsing requests with identical discovery behavior
export async function searchBrowsingCandidates(
  userId: number,
  filters: BrowsingFilters = {}
): Promise<PaginatedBrowsingResult> {
  return getBrowsingCandidates(userId, filters);
}
