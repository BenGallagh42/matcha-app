// import { defineConfig } from 'vitest/config';

// export default defineConfig({
//   test: {
//     globals: true,
//     environment: 'node',
//     include: ['test/**/*.test.ts'],
//     setupFiles: ['./test/setup.ts'],
//     css: false,
//   },
// });

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['test/**/*.test.ts'],
    setupFiles: ['./test/setup.ts'],
    testTimeout: 30000,
    env: {
      DATABASE_URL: 'postgresql://42Monkey:REDACTED@db:5432/matcha_db',
      JWT_SECRET: 'REDACTED',
      SMTP_HOST: 'smtp.mailtrap.io',
      SMTP_PORT: '587',
      SMTP_USER: '42Monkey',
      SMTP_PASS: 'password123?',
      CLIENT_URL: 'http://localhost:3000',
    },
    css: false,
  },
});
