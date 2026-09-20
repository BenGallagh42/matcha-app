import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import pool from '../../config/db';
import { env } from '../../config/env';
import { hashPassword, comparePassword, validatePasswordPolicy } from '../../utils/password.util';
import { sendVerificationEmail, sendPasswordResetEmail } from '../../utils/mailer';

export interface RegisterUserData {
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  password: string;
}

export interface LoginUserData {
  username: string;
  password: string;
}

export async function registerUser(data: RegisterUserData): Promise<{ id: number; email: string; username: string }> {
  const existingUser = await pool.query(
    'SELECT id FROM users WHERE email = $1 OR username = $2',
    [data.email, data.username]
  );

  if (existingUser.rows.length > 0) {
    throw new Error('Email or username is already taken');
  }

  const passwordHash = await hashPassword(data.password);
  const verificationToken = crypto.randomBytes(32).toString('hex');
  const tokenExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const userRes = await client.query<{ id: number; email: string; username: string }>(
      `INSERT INTO users (email, username, first_name, last_name, password_hash, verification_token, verification_token_expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, email, username`,
      [data.email, data.username, data.firstName, data.lastName, passwordHash, verificationToken, tokenExpiresAt]
    );

    const user = userRes.rows[0];

    await client.query(
      `INSERT INTO profiles (user_id, gender, sexual_preference, biography)
       VALUES ($1, $2, $3, $4)`,
      [user.id, null, 'bisexual', '']
    );

    await client.query('COMMIT');

    sendVerificationEmail(user.email, verificationToken).catch((err) => {
      console.error('Failed to send verification email during registration:', err);
    });

    return user;
  } catch (err: unknown) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function verifyEmailToken(token: string): Promise<void> {
  const result = await pool.query(
    `UPDATE users
     SET email = COALESCE(pending_email, email),
         pending_email = NULL,
         is_verified = TRUE,
         verification_token = NULL,
         verification_token_expires_at = NULL
     WHERE verification_token = $1
       AND verification_token_expires_at > NOW()
     RETURNING id`,
    [token]
  );

  if (result.rows.length === 0) {
    throw new Error('Invalid or expired verification token');
  }
}

export async function authenticateUser(data: LoginUserData): Promise<{ token: string; user: { id: number; username: string; email: string } }> {
  const result = await pool.query(
    'SELECT id, username, email, password_hash, is_verified FROM users WHERE username = $1 OR email = $1',
    [data.username]
  );

  if (result.rows.length === 0) {
    throw new Error('Invalid credentials');
  }

  const user = result.rows[0];

  const isValidPassword = await comparePassword(data.password, user.password_hash);
  if (!isValidPassword) {
    throw new Error('Invalid credentials');
  }

  if (!user.is_verified) {
    throw new Error('Please verify your email address before logging in');
  }

  const token = jwt.sign(
    { userId: user.id, username: user.username },
    env.JWT_SECRET,
    { expiresIn: '24h' }
  );

  return {
    token,
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
    },
  };
}

export async function requestPasswordReset(email: string): Promise<void> {
  const result = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
  if (result.rows.length === 0) {
    return;
  }

  const userId = result.rows.length > 0 ? result.rows[0].id : null;
  if (!userId) return;

  const resetToken = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

  await pool.query(
    'UPDATE users SET reset_token = $1, reset_token_expires_at = $2 WHERE id = $3',
    [resetToken, expiresAt, userId]
  );

  try {
    await sendPasswordResetEmail(email, resetToken);
  } catch (err: unknown) {
    console.error('Failed to send password reset email:', err);
  }
}

export async function confirmPasswordReset(token: string, newPassword: string): Promise<void> {
  const passwordCheck = validatePasswordPolicy(newPassword);
  if (!passwordCheck.isValid) {
    throw new Error(passwordCheck.error || 'Invalid password');
  }

  const result = await pool.query(
    'SELECT id FROM users WHERE reset_token = $1 AND reset_token_expires_at > NOW()',
    [token]
  );
  if (result.rows.length === 0) {
    throw new Error('Invalid or expired reset token');
  }

  const userId = result.rows[0].id;
  const passwordHash = await hashPassword(newPassword);

  await pool.query(
    'UPDATE users SET password_hash = $1, reset_token = NULL, reset_token_expires_at = NULL WHERE id = $2',
    [passwordHash, userId]
  );
}

export async function authenticateWith42(code: string): Promise<{ token: string; user: { id: number; username: string; email: string } }> {
  // exchanges code for access token using validated env
  const tokenResponse = await fetch('https://api.intra.42.fr/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: env.FORTYTWO_CLIENT_ID,
      client_secret: env.FORTYTWO_CLIENT_SECRET,
      code,
      redirect_uri: env.FORTYTWO_CALLBACK_URL,
    }),
  });

  if (!tokenResponse.ok) {
    throw new Error('Failed to obtain access token from 42 Intra');
  }

  const tokenData = (await tokenResponse.json()) as { access_token: string };

  // fetches user profile from 42 Intra
  const userResponse = await fetch('https://api.intra.42.fr/v2/me', {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });

  if (!userResponse.ok) {
    throw new Error('Failed to fetch user profile from 42 Intra');
  }

  const intraUser = (await userResponse.json()) as {
    id: number;
    login: string;
    email: string;
    first_name: string;
    last_name: string;
  };

  // matches strictly by fortytwo_id
  let userResult = await pool.query(
    'SELECT id, username, email FROM users WHERE fortytwo_id = $1',
    [intraUser.id]
  );

  let user = userResult.rows[0];

  if (!user) {
    // checks if email is already registered
    const emailResult = await pool.query(
      'SELECT id, username, email, fortytwo_id FROM users WHERE email = $1',
      [intraUser.email]
    );

    if (emailResult.rows.length > 0) {
      const existingUser = emailResult.rows[0];
      if (!existingUser.fortytwo_id) {
        throw new Error('An account with this email already exists. Please log in with your password.');
      }
    }

    // checks if username is unique
    let username = intraUser.login;
    const existingUsernameRes = await pool.query('SELECT id FROM users WHERE username = $1', [username]);
    if (existingUsernameRes.rows.length > 0) {
      username = `${intraUser.login}_42`;
    }

    // creates new user linked to fortytwo_id
    const randomPassword = crypto.randomBytes(16).toString('hex');
    const passwordHash = await hashPassword(randomPassword);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const newUserRes = await client.query<{ id: number; email: string; username: string }>(
        `INSERT INTO users (email, username, first_name, last_name, password_hash, is_verified, fortytwo_id)
         VALUES ($1, $2, $3, $4, $5, TRUE, $6)
         RETURNING id, email, username`,
        [intraUser.email, username, intraUser.first_name, intraUser.last_name, passwordHash, intraUser.id]
      );

      user = newUserRes.rows[0];

      await client.query(
        `INSERT INTO profiles (user_id, gender, sexual_preference, biography)
         VALUES ($1, $2, $3, $4)`,
        [user.id, null, 'bisexual', '']
      );

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  const token = jwt.sign(
    { userId: user.id, username: user.username },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN as any || '7d' }
  );

  return {
    token,
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
    },
  };
}
