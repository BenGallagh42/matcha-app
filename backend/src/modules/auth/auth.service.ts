import crypto from 'crypto';
import jwt, { SignOptions } from 'jsonwebtoken';
import { PoolClient } from 'pg';
import pool from '../../config/db';
import { env } from '../../config/env';
import { hashPassword, comparePassword, validatePasswordPolicy } from '../../utils/password.util';
import { sendVerificationEmail, sendPasswordResetEmail } from '../../utils/mailer';
import { AppError } from '../../utils/errors';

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

// registers a new user, hashes their password, initializes their profile, and triggers verification email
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

    const userRes = await client.query(
      `INSERT INTO users (email, username, first_name, last_name, password_hash, verification_token, verification_token_expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, email, username`,
      [data.email, data.username, data.firstName, data.lastName, passwordHash, verificationToken, tokenExpiresAt]
    );

    const user = userRes.rows[0] as { id: number; email: string; username: string };

    await client.query(
      `INSERT INTO profiles (user_id, gender, sexual_preference, biography)
       VALUES ($1, $2, $3, $4)`,
      [user.id, null, 'bisexual', '']
    );

    await client.query('COMMIT');

    sendVerificationEmail(user.email, verificationToken).catch((err: unknown) => {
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

// verifies a user's email address using the provided token and activates the account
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

// authenticates a user with credentials and returns a signed JWT session token
export async function authenticateUser(data: LoginUserData): Promise<{ token: string; user: { id: number; username: string; email: string } }> {
  const result = await pool.query(
    'SELECT id, username, email, password_hash, is_verified FROM users WHERE username = $1 OR email = $1',
    [data.username.trim().toLowerCase()]
  );

  // AppError, not Error: handleLogin forwards to the global handler, which answers
  // 500 for anything it cannot place, and a refused login is not a server failure.
  if (result.rows.length === 0) {
    throw new AppError('Invalid credentials', 401);
  }

  const user = result.rows[0];

  if (!user.password_hash) {
    throw new AppError('This account was created with 42. Use Sign in with 42.', 401, 'use_42');
  }

  const isValidPassword = await comparePassword(data.password, user.password_hash);
  if (!isValidPassword) {
    throw new AppError('Invalid credentials', 401);
  }

  if (!user.is_verified) {
    throw new AppError('Please verify your email address before logging in', 401);
  }

  const token = jwt.sign(
    { userId: user.id, username: user.username },
    env.JWT_SECRET,
    { expiresIn: (env.JWT_EXPIRES_IN as SignOptions['expiresIn']) || '7d' }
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

// generates and sends a password reset token to the user's email if the account exists
export async function requestPasswordReset(email: string): Promise<void> {
  const result = await pool.query('SELECT id, password_hash FROM users WHERE email = $1', [email.trim().toLowerCase()]);
  if (result.rows.length === 0) {
    return;
  }

  const user = result.rows[0];

  if (!user.password_hash) {
    return;
  }

  const resetToken = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

  await pool.query(
    'UPDATE users SET reset_token = $1, reset_token_expires_at = $2 WHERE id = $3',
    [resetToken, expiresAt, user.id]
  );

  try {
    await sendPasswordResetEmail(email, resetToken);
  } catch (err: unknown) {
    console.error('Failed to send password reset email:', err);
  }
}

// validates a password reset token and updates the user's password hash
export async function confirmPasswordReset(token: string, newPassword: string): Promise<void> {
  const passwordCheck = validatePasswordPolicy(newPassword);
  if (!passwordCheck.isValid) {
    throw new Error(passwordCheck.error || 'Invalid password');
  }

  const result = await pool.query(
    'SELECT id, password_hash FROM users WHERE reset_token = $1 AND reset_token_expires_at > NOW()',
    [token]
  );
  if (result.rows.length === 0) {
    throw new Error('Invalid or expired reset token');
  }

  const user = result.rows[0];

  if (!user.password_hash) {
    throw new Error('This account signs in with 42 and cannot set a Matcha password.');
  }

  const passwordHash = await hashPassword(newPassword);

  await pool.query(
    'UPDATE users SET password_hash = $1, reset_token = NULL, reset_token_expires_at = NULL WHERE id = $2',
    [passwordHash, user.id]
  );
}

// exchanges an OAuth authorization code for a 42 API access token
async function handleTokenExchange(code: string): Promise<string> {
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
  return tokenData.access_token;
}

// fetches the authenticated user's profile details from the 42 Intra API
async function handleIntraProfileFetch(accessToken: string): Promise<{
  id: number;
  login: string;
  email: string;
  first_name: string;
  last_name: string;
}> {
  const userResponse = await fetch('https://api.intra.42.fr/v2/me', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!userResponse.ok) {
    throw new Error('Failed to fetch user profile from 42 Intra');
  }

  return (await userResponse.json()) as {
    id: number;
    login: string;
    email: string;
    first_name: string;
    last_name: string;
  };
}

// resolves username collisions by appending unique numeric suffixes for 42 accounts
async function handleUsernameResolution(client: PoolClient, baseLogin: string): Promise<string> {
  let username = baseLogin;
  let suffix = 0;
  while (true) {
    const existingUsernameRes = await client.query('SELECT id FROM users WHERE username = $1', [username]);
    if (existingUsernameRes.rows.length === 0) {
      break;
    }
    suffix++;
    username = suffix === 1 ? `${baseLogin}_42` : `${baseLogin}_42_${suffix}`;
  }
  return username;
}

// creates a new user record and profile linked to a 42 Intra account ID
async function handle42UserCreation(client: PoolClient, intraUser: {
  id: number;
  login: string;
  email: string;
  first_name: string;
  last_name: string;
}) {
  const emailResult = await client.query(
    'SELECT id, username, email, fortytwo_id FROM users WHERE email = $1',
    [intraUser.email]
  );

  if (emailResult.rows.length > 0) {
    const existingUser = emailResult.rows[0];
    if (!existingUser.fortytwo_id) {
      throw new Error('An account with this email already exists. Please log in with your password.');
    }
  }

  const username = await handleUsernameResolution(client, intraUser.login);

  const newUserRes = await client.query(
    `INSERT INTO users (email, username, first_name, last_name, password_hash, is_verified, fortytwo_id)
     VALUES ($1, $2, $3, $4, NULL, TRUE, $5)
     RETURNING id, email, username`,
    [intraUser.email, username, intraUser.first_name, intraUser.last_name, intraUser.id]
  );

  const user = newUserRes.rows[0] as { id: number; email: string; username: string };

  await client.query(
    `INSERT INTO profiles (user_id, gender, sexual_preference, biography)
     VALUES ($1, NULL, 'bisexual', '')`,
    [user.id]
  );

  return user;
}

// authenticates a user account via 42 OAuth and returns a session JWT.
export async function authenticateWith42(code: string): Promise<{ token: string; user: { id: number; username: string; email: string } }> {
  const accessToken = await handleTokenExchange(code);
  const intraUser = await handleIntraProfileFetch(accessToken);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    let userResult = await client.query(
      'SELECT id, username, email FROM users WHERE fortytwo_id = $1',
      [intraUser.id]
    );

    let user = userResult.rows[0];

    if (!user) {
      user = await handle42UserCreation(client, intraUser);
    }

    await client.query('COMMIT');

    const token = jwt.sign(
      { userId: user.id, username: user.username },
      env.JWT_SECRET,
      { expiresIn: (env.JWT_EXPIRES_IN as SignOptions['expiresIn']) || '7d' }
    );

    return {
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
      },
    };
  } catch (err: unknown) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
