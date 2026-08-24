// import { Pool } from 'pg';
// import { env } from './env';

// const pool = new Pool({
//   connectionString: env.DATABASE_URL,
// });

// export default pool;

import { Pool } from 'pg';
import { env } from './env';

// Replace 'localhost' or '127.0.0.1' with 'db' when executing inside container
const connectionString = env.DATABASE_URL.replace(/@localhost:/, '@db:').replace(/@127\.0\.0\.1:/, '@db:');

const pool = new Pool({
  connectionString,
});

export default pool;
