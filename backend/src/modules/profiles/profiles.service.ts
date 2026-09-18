import crypto from 'crypto';
import pool from '../../config/db';
import { sendVerificationEmail } from '../../utils/mailer';
import { calculateDistanceKm } from '../../utils/distance.util';
import { comparePassword, hashPassword, validatePasswordPolicy } from '../../utils/password.util';
import { AppError } from '../../utils/errors';

export interface UserProfileData {
  userId: number;
  username: string;
  email?: string;
  firstName: string;
  lastName: string;
  gender: string | null;
  sexualPreference: string | null;
  biography: string | null;
  birthdate: string | null;
  age: number | null;
  fameRating: number;
  latitude?: number | null;
  longitude?: number | null;
  locationName: string | null;
  isCustomLocation: boolean;
  isOnline: boolean;
  lastSeen: Date | null;
  tags: string[];
  pictures: Array<{ id: number; url: string; isProfilePicture: boolean }>;
  distance?: number | null;
  hasLikedViewer?: boolean;
  hasLikedTarget?: boolean;
  isConnected?: boolean;
}

export async function getProfileByUserId(
  userId: number,
  viewerId?: number
): Promise<UserProfileData | null> {
  // Item 3: Check if target user has blocked the viewer (One-directional block check)
  if (viewerId !== undefined && viewerId !== userId) {
    const blockCheck = await pool.query(
      `SELECT 1 FROM blocks WHERE blocker_id = $1 AND blocked_id = $2`,
      [userId, viewerId]
    );
    if (blockCheck.rows.length > 0) {
      throw new Error('Profile unavailable');
    }
  }

  const userRes = await pool.query(
    `SELECT u.id, u.username, u.email, u.first_name, u.last_name,
            p.gender, p.sexual_preference, p.biography, p.birthdate,
            EXTRACT(YEAR FROM AGE(NOW(), p.birthdate))::int as age,
            p.fame_rating, p.latitude, p.longitude, p.location_name,
            p.is_custom_location, p.is_online, p.last_seen
     FROM users u
     LEFT JOIN profiles p ON u.id = p.user_id
     WHERE u.id = $1`,
    [userId]
  );

  if (userRes.rows.length === 0) {
    return null;
  }

  const user = userRes.rows[0];

  const tagsRes = await pool.query(
    `SELECT t.name FROM tags t
     JOIN profile_tags pt ON t.id = pt.tag_id
     WHERE pt.user_id = $1`,
    [userId]
  );

  const picturesRes = await pool.query(
    `SELECT id, url, is_profile_picture FROM pictures WHERE user_id = $1 ORDER BY id ASC`,
    [userId]
  );

  const isOwner = viewerId === undefined || viewerId === userId;

  const profile: UserProfileData = {
    userId: user.id,
    username: user.username,
    ...(isOwner && { email: user.email }),
    firstName: user.first_name,
    lastName: user.last_name,
    gender: user.gender,
    sexualPreference: user.sexual_preference,
    biography: user.biography,
    birthdate: user.birthdate ? new Date(user.birthdate).toISOString().split('T')[0] : null,
    age: user.age !== null ? parseInt(user.age, 10) : null,
    fameRating: parseFloat(user.fame_rating),
    ...(isOwner && {
      latitude: user.latitude !== null ? parseFloat(user.latitude) : null,
      longitude: user.longitude !== null ? parseFloat(user.longitude) : null,
    }),
    locationName: user.location_name,
    isCustomLocation: user.is_custom_location,
    isOnline: user.is_online,
    lastSeen: user.last_seen,
    tags: tagsRes.rows.map((row) => row.name),
    pictures: picturesRes.rows.map((row) => ({
      id: row.id,
      url: row.url,
      isProfilePicture: row.is_profile_picture,
    })),
  };

  if (viewerId !== undefined && viewerId !== userId) {
    const viewerLocRes = await pool.query(
      `SELECT latitude, longitude FROM profiles WHERE user_id = $1`,
      [viewerId]
    );

    if (
      viewerLocRes.rows.length > 0 &&
      viewerLocRes.rows[0].latitude !== null &&
      viewerLocRes.rows[0].longitude !== null &&
      user.latitude !== null &&
      user.longitude !== null
    ) {
      const vLat = parseFloat(viewerLocRes.rows[0].latitude);
      const vLng = parseFloat(viewerLocRes.rows[0].longitude);
      const tLat = parseFloat(user.latitude);
      const tLng = parseFloat(user.longitude);

      if (!isNaN(vLat) && !isNaN(vLng) && !isNaN(tLat) && !isNaN(tLng)) {
        profile.distance = calculateDistanceKm(vLat, vLng, tLat, tLng);
      }
    }

    const likeRes = await pool.query(
      `SELECT
         EXISTS(SELECT 1 FROM likes WHERE liker_id = $1 AND liked_id = $2) AS viewer_liked_them,
         EXISTS(SELECT 1 FROM likes WHERE liker_id = $2 AND liked_id = $1) AS they_liked_viewer`,
      [viewerId, userId]
    );
    const { viewer_liked_them, they_liked_viewer } = likeRes.rows[0];
    profile.hasLikedViewer = they_liked_viewer;
    profile.hasLikedTarget = viewer_liked_them;
    profile.isConnected = viewer_liked_them && they_liked_viewer;
  }

  return profile;
}

export async function updateProfile(
  userId: number,
  data: {
    firstName?: string;
    lastName?: string;
    email?: string;
    gender?: string;
    sexualPreference?: string;
    biography?: string;
    birthdate?: string;
    latitude?: number;
    longitude?: number;
    locationName?: string;
    isCustomLocation?: boolean;
    tags?: string[];
  }
): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Validate Birthdate (Must be 18+)
    if (data.birthdate !== undefined) {
      const birthDateObj = new Date(data.birthdate);
      if (isNaN(birthDateObj.getTime())) {
        throw new Error('Invalid birthdate format. Expected YYYY-MM-DD.');
      }
      const ageMs = Date.now() - birthDateObj.getTime();
      const ageDate = new Date(ageMs);
      const calculatedAge = Math.abs(ageDate.getUTCFullYear() - 1970);
      if (calculatedAge < 18) {
        throw new Error('You must be at least 18 years old.');
      }
    }

    // Validate Biography Length
    if (data.biography !== undefined && data.biography !== null) {
      if (data.biography.length > 500) {
        throw new Error('Biography must not exceed 500 characters.');
      }
    }

    // User Credentials & Pending Email Workflow
    let newVerificationToken: string | null = null;
    let tokenExpiresAt: Date | null = null;
    let targetEmail: string | null = null;
    let emailChanged = false;

    if (data.firstName || data.lastName || data.email !== undefined) {
      const currentUserRes = await client.query(`SELECT email FROM users WHERE id = $1`, [userId]);
      const currentEmail = currentUserRes.rows[0]?.email;

      if (data.email !== undefined) {
        targetEmail = data.email.trim().toLowerCase();
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(targetEmail)) {
          throw new Error('Please provide a valid email address.');
        }

        if (targetEmail !== currentEmail?.toLowerCase()) {
          const duplicateCheck = await client.query(
            `SELECT id FROM users WHERE (LOWER(email) = $1 OR LOWER(pending_email) = $1) AND id != $2`,
            [targetEmail, userId]
          );
          if (duplicateCheck.rows.length > 0) {
            throw new Error('Email address is already in use by another account.');
          }

          emailChanged = true;
          newVerificationToken = crypto.randomBytes(32).toString('hex');
          tokenExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
        }
      }

      await client.query(
        `UPDATE users
         SET first_name = COALESCE($1, first_name),
             last_name = COALESCE($2, last_name),
             pending_email = CASE WHEN $3 = TRUE THEN $4 ELSE pending_email END,
             verification_token = CASE WHEN $3 = TRUE THEN $5 ELSE verification_token END,
             verification_token_expires_at = CASE WHEN $3 = TRUE THEN $6 ELSE verification_token_expires_at END
         WHERE id = $7`,
        [
          data.firstName ? data.firstName.trim() : null,
          data.lastName ? data.lastName.trim() : null,
          emailChanged,
          targetEmail,
          newVerificationToken,
          tokenExpiresAt,
          userId,
        ]
      );
    }

    // Profiles Table Upsert
    const isCustom = data.isCustomLocation ?? false;

    const lat = data.latitude !== undefined ? data.latitude : null;
    const lng = data.longitude !== undefined ? data.longitude : null;
    const locName = data.locationName ? data.locationName.trim() : null;

    await client.query(
      `INSERT INTO profiles (user_id, gender, sexual_preference, biography, birthdate, latitude, longitude, location_name, is_custom_location)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (user_id) DO UPDATE SET
         gender = COALESCE(EXCLUDED.gender, profiles.gender),
         sexual_preference = COALESCE(EXCLUDED.sexual_preference, profiles.sexual_preference),
         biography = COALESCE(EXCLUDED.biography, profiles.biography),
         birthdate = COALESCE(EXCLUDED.birthdate, profiles.birthdate),
         latitude = COALESCE(EXCLUDED.latitude, profiles.latitude),
         longitude = COALESCE(EXCLUDED.longitude, profiles.longitude),
         location_name = COALESCE(EXCLUDED.location_name, profiles.location_name),
         is_custom_location = EXCLUDED.is_custom_location`,
      [
        userId,
        data.gender || null,
        data.sexualPreference || 'bisexual',
        data.biography || null,
        data.birthdate || null,
        lat,
        lng,
        locName,
        isCustom,
      ]
    );

    // Tags Reset & Upsert
    if (data.tags) {
      await client.query(`DELETE FROM profile_tags WHERE user_id = $1`, [userId]);

      for (const tagName of data.tags) {
        const cleanTag = tagName.trim().toLowerCase();
        if (!cleanTag) continue;

        const tagRes = await client.query<{ id: number }>(
          `INSERT INTO tags (name) VALUES ($1) ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
          [cleanTag]
        );
        const tagId = tagRes.rows[0].id;

        await client.query(
          `INSERT INTO profile_tags (user_id, tag_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [userId, tagId]
        );
      }
    }

    await client.query('COMMIT');

    // Send Verification Email asynchronously to the NEW address if email changed
    if (newVerificationToken && targetEmail) {
      sendVerificationEmail(targetEmail, newVerificationToken).catch((err) => {
        console.error('Failed to send email verification update link:', err);
      });
    }
  } catch (err: unknown) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export interface InteractionUserSummary {
  userId: number;
  username: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  timestamp: Date;
}

export async function getProfileViews(userId: number): Promise<InteractionUserSummary[]> {
  const result = await pool.query(
    `SELECT u.id as user_id, u.username, u.first_name, u.last_name, v.created_at as timestamp,
            (SELECT url FROM pictures WHERE user_id = u.id AND is_profile_picture = TRUE LIMIT 1) as avatar_url
     FROM views v
     JOIN users u ON v.viewer_id = u.id
     WHERE v.viewed_id = $1
     ORDER BY v.created_at DESC`,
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

export async function getProfileLikes(userId: number): Promise<InteractionUserSummary[]> {
  const result = await pool.query(
    `SELECT u.id as user_id, u.username, u.first_name, u.last_name, l.created_at as timestamp,
            (SELECT url FROM pictures WHERE user_id = u.id AND is_profile_picture = TRUE LIMIT 1) as avatar_url
     FROM likes l
     JOIN users u ON l.liker_id = u.id
     WHERE l.liked_id = $1
     ORDER BY l.created_at DESC`,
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

/**
 * Changing your own password while signed in (IV.2 requires registration details
 * to stay editable). The current password is required so that a borrowed session
 * cannot lock the owner out, and the new one goes through the same policy as
 * registration rather than a looser one.
 */
export async function changePassword(
  userId: number,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
    throw new AppError('Both the current and the new password are required.', 400);
  }

  const policy = validatePasswordPolicy(newPassword);
  if (!policy.isValid) {
    throw new AppError(policy.error || 'That password does not meet the requirements.', 400);
  }

  const result = await pool.query<{ password_hash: string }>(
    'SELECT password_hash FROM users WHERE id = $1',
    [userId]
  );
  const row = result.rows[0];
  if (!row) {
    throw new AppError('Account not found.', 404);
  }

  const matches = await comparePassword(currentPassword, row.password_hash);
  if (!matches) {
    // 403, not 401: the session is valid, it is the typed password that is wrong.
    // A 401 here would tell the client its token is dead and log the user out.
    throw new AppError('Your current password is not correct.', 403);
  }

  if (await comparePassword(newPassword, row.password_hash)) {
    throw new AppError('The new password has to be different from the current one.', 400);
  }

  await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [
    await hashPassword(newPassword),
    userId,
  ]);
}
