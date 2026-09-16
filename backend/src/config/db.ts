import { Pool } from 'pg';
import { env } from './env';

// Ensure host replacement handles container networking correctly
const connectionString = env.DATABASE_URL.replace(/@localhost:/, '@db:').replace(/@127\.0\.0\.1:/, '@db:');

const pool = new Pool({
  connectionString,
  database: env.DB_NAME,     // Forces node-postgres to use 'matcha_db' explicitly
  user: env.DB_USER,         // Forces '42Monkey' as the user, not the DB
  password: env.DB_PASSWORD, // Explicit password
});

export default pool;
