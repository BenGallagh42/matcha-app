import { Pool } from 'pg';
import { env } from './env';

const connectionString = env.DATABASE_URL.replace(/@localhost:/, '@db:').replace(/@127\.0\.0\.1:/, '@db:');

const pool = new Pool({
  connectionString,
});

console.log('Connecting with URL:', connectionString);
export default pool;
