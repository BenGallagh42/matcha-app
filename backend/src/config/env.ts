import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

function required(key: string): string {
  const value = process.env[key]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

export const env = {
  // Server
  NODE_ENV: required('NODE_ENV'),
  PORT: parseInt(required('PORT'), 10),

  // Database
  DB_HOST: required('DB_HOST'),
  DB_PORT: parseInt(required('DB_PORT'), 10),
  DB_USER: required('DB_USER'),
  DB_PASSWORD: required('DB_PASSWORD'),
  DB_NAME: required('DB_NAME'),
  DATABASE_URL: required('DATABASE_URL'),

  // Auth & Security
  JWT_SECRET: required('JWT_SECRET'),
  JWT_EXPIRES_IN: required('JWT_EXPIRES_IN'),

  // Email SMTP
  SMTP_HOST: required('SMTP_HOST'),
  SMTP_PORT: parseInt(required('SMTP_PORT'), 10),
  SMTP_SECURE: process.env.SMTP_SECURE?.trim() === 'true',
  SMTP_USER: required('SMTP_USER'),
  SMTP_PASS: required('SMTP_PASS'),
  SMTP_FROM: process.env.SMTP_FROM?.trim() || required('SMTP_USER'),

  // 42 OAuth
  FORTYTWO_CLIENT_ID: process.env.FORTYTWO_CLIENT_ID?.trim() || '',
  FORTYTWO_CLIENT_SECRET: process.env.FORTYTWO_CLIENT_SECRET?.trim() || '',
  FORTYTWO_CALLBACK_URL: process.env.FORTYTWO_CALLBACK_URL?.trim() || '',

  // Application URLs
  BACKEND_URL: required('BACKEND_URL'),
  FRONTEND_URL: required('FRONTEND_URL'),
};
