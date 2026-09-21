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
  latitude: number | null;
  longitude: number | null;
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

interface CurrentUserContext {
  gender: string;
  sexual_preference: string;
  latitude: number;
  longitude: number;
  fame_rating: number;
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

export async function queryIsProfileComplete(userId: number): Promise<boolean> {
  const result = await pool.query<UserProfileCheckRow>(
    `SELECT p.gender, p.sexual_preference, p.biography, p.latitude, p.longitude, p.fame_rating,
            (SELECT COUNT(*) FROM pictures pic WHERE pic.user_id = $1 AND pic.is_profile_picture = true) as avatar_count
     FROM profiles p
     WHERE p.user_id = $1`,
    [userId]
  );

  if (result.rows.length === 0)
    return false;

  const profile = result.rows[0];
  const avatarCount = parseInt(profile.avatar_count, 10);

  if (!profile.gender || !profile.sexual_preference || !profile.biography)
    return false;

  if (profile.latitude === null || profile.longitude === null)
    return false;

  if (isNaN(avatarCount) || avatarCount === 0)
    return false;

  return true;
}

async function queryCurrentUserContext(userId: number): Promise<CurrentUserContext> {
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

  const row = userRes.rows[0];
  return {
    gender: row.gender || 'other',
    sexual_preference: row.sexual_preference || 'bisexual',
    latitude: parseFloat(String(row.latitude)),
    longitude: parseFloat(String(row.longitude)),
    fame_rating: parseFloat(String(row.fame_rating)),
  };
}

function queryBuildCandidates(userId: number, currentUser: CurrentUserContext, filters: BrowsingFilters): { query: string; params: (string | number | string[])[] } {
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
      AND (CASE WHEN $2 = 'male' THEN p.gender = 'male' WHEN $2 = 'female' THEN p.gender = 'female' ELSE TRUE END)
      AND (CASE WHEN COALESCE(p.sexual_preference, 'bisexual') = 'male' THEN $3 = 'male' WHEN COALESCE(p.sexual_preference, 'bisexual') = 'female' THEN $3 = 'female' ELSE TRUE END)
  `;

  const prefTarget = currentUser.sexual_preference === 'male' ? 'male' : currentUser.sexual_preference === 'female' ? 'female' : 'bisexual';
  const genderTarget = currentUser.gender;

  const params: (string | number | string[])[] = [userId, prefTarget, genderTarget];

  if (filters.minAge) {
    params.push(Number(filters.minAge));
    query += ` AND EXTRACT(YEAR FROM AGE(NOW(), p.birthdate)) >= $${params.length}`;
  }
  if (filters.maxAge) {
    params.push(Number(filters.maxAge));
    query += ` AND EXTRACT(YEAR FROM AGE(NOW(), p.birthdate)) <= $${params.length}`;
  }
  if (filters.minFame) {
    params.push(Number(filters.minFame));
    query += ` AND p.fame_rating >= $${params.length}`;
  }
  if (filters.maxFame) {
    params.push(Number(filters.maxFame));
    query += ` AND p.fame_rating <= $${params.length}`;
  }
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

  return { query, params };
}

function handleProcessAndFilterRows(rows: CandidateRow[], currentUser: CurrentUserContext, filters: BrowsingFilters): BrowsingCandidate[] {
  const maxDistance = filters.maxDistance ? Number(filters.maxDistance) : 1000;

  const candidates = rows
    .map((row): BrowsingCandidate => {
      const lat = parseFloat(String(row.latitude));
      const lng = parseFloat(String(row.longitude));
      const fame = parseFloat(String(row.fame_rating));

      const rawDistance = calculateDistanceKm(currentUser.latitude, currentUser.longitude, lat, lng);
      const distance = Math.round(rawDistance * 10) / 10;
      const matchScore = calculateMatchScore({ distance: rawDistance, common_tags_count: row.common_tags_count, fame_rating: fame });

      const latitude = Math.round(lat * 1000) / 1000;
      const longitude = Math.round(lng * 1000) / 1000;

      const { latitude: _lat, longitude: _lng, ...rest } = row;
      return {
        ...rest,
        fame_rating: fame,
        latitude,
        longitude,
        distance,
        matchScore
      };
    })
    .filter((c) => c.distance <= maxDistance);

  return handleFilterCandidates(candidates, filters);
}

function handleFilterCandidates(candidates: BrowsingCandidate[], filters: { sortBy?: string; order?: string }): BrowsingCandidate[] {
  if (filters.sortBy) {
    const order = filters.order === 'desc' ? -1 : 1;
    const getValue = {
      age: (user: BrowsingCandidate) => user.age || 0,
      fame: (user: BrowsingCandidate) => user.fame_rating,
      commonTags: (user: BrowsingCandidate) => user.common_tags_count,
    }[filters.sortBy] || ((user: BrowsingCandidate) => user.distance);

    return candidates.sort((a, b) => (getValue(a) - getValue(b)) * order);
  }

  return candidates.sort((a, b) => (b.matchScore || 0) - (a.matchScore || 0));
}

export async function getBrowsingCandidates(
  userId: number,
  filters: BrowsingFilters = {}
): Promise<PaginatedBrowsingResult> {
  if (!(await queryIsProfileComplete(userId))) {
    throw new Error('Profile incomplete. Please upload an avatar, fill in required fields, and set your location before browsing.');
  }

  const currentUser = await queryCurrentUserContext(userId);
  const { query, params } = queryBuildCandidates(userId, currentUser, filters);

  const candidateRes = await pool.query<CandidateRow>(query, params);
  const candidates = handleProcessAndFilterRows(candidateRes.rows, currentUser, filters);

  const total = candidates.length;
  const limit = filters.limit !== undefined ? Number(filters.limit) : 20;
  const offset = filters.offset !== undefined ? Number(filters.offset) : 0;

  return {
    data: candidates.slice(offset, offset + limit),
    total,
    limit,
    offset,
  };
}

export async function searchBrowsingCandidates(
  userId: number,
  filters: BrowsingFilters = {}
): Promise<PaginatedBrowsingResult> {
  return getBrowsingCandidates(userId, filters);
}
