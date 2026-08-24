// test/setup.ts
// Provides dummy env vars so tests never depend on a real .env file.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
process.env.JWT_SECRET = 'test_jwt_secret_for_unit_tests_only';
process.env.SMTP_HOST = 'smtp.test.local';
process.env.SMTP_USER = 'test_user';
process.env.SMTP_PASS = 'test_pass';
