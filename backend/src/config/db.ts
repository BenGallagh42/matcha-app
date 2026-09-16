import { Pool } from 'pg';
import { env } from './env';

// Ensure host replacement handles container networking correctly
const connectionString = env.DATABASE_URL.replace(/@localhost:/, '@db:').replace(/@127\.0\.0\.1:/, '@db:');

const pool = new Pool({
  connectionString,
  database: env.DB_NAME,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
});

export default pool;
