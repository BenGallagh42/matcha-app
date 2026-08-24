import pool from '../../config/db';

export async function addPicture(userId: number, url: string): Promise<{ id: number; url: string; isProfilePicture: boolean }> {
  const countRes = await pool.query(`SELECT COUNT(*) FROM pictures WHERE user_id = $1`, [userId]);
  const count = parseInt(countRes.rows[0].count, 10);

  if (count >= 5) {
    throw new Error('Maximum limit of 5 pictures reached');
  }

  const isProfilePicture = count === 0;

  const result = await pool.query(
    `INSERT INTO pictures (user_id, url, is_profile_picture) VALUES ($1, $2, $3) RETURNING id, url, is_profile_picture`,
    [userId, url, isProfilePicture]
  );

  return {
    id: result.rows[0].id,
    url: result.rows[0].url,
    isProfilePicture: result.rows[0].is_profile_picture,
  };
}

export async function setAvatarPicture(userId: number, pictureId: number): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const checkRes = await client.query(
      `SELECT id FROM pictures WHERE id = $1 AND user_id = $2`,
      [pictureId, userId]
    );

    if (checkRes.rows.length === 0) {
      throw new Error('Picture not found or unauthorized');
    }

    await client.query(`UPDATE pictures SET is_profile_picture = FALSE WHERE user_id = $1`, [userId]);
    await client.query(`UPDATE pictures SET is_profile_picture = TRUE WHERE id = $1 AND user_id = $2`, [pictureId, userId]);

    await client.query('COMMIT');
  } catch (err: unknown) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function deletePicture(userId: number, pictureId: number): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const picRes = await client.query(
      `SELECT is_profile_picture FROM pictures WHERE id = $1 AND user_id = $2`,
      [pictureId, userId]
    );

    if (picRes.rows.length === 0) {
      throw new Error('Picture not found or unauthorized');
    }

    const wasAvatar = picRes.rows[0].is_profile_picture;

    await client.query(`DELETE FROM pictures WHERE id = $1 AND user_id = $2`, [pictureId, userId]);

    if (wasAvatar) {
      const remainingRes = await client.query(
        `SELECT id FROM pictures WHERE user_id = $1 ORDER BY id ASC LIMIT 1`,
        [userId]
      );
      if (remainingRes.rows.length > 0) {
        await client.query(`UPDATE pictures SET is_profile_picture = TRUE WHERE id = $1`, [remainingRes.rows[0].id]);
      }
    }

    await client.query('COMMIT');
  } catch (err: unknown) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
