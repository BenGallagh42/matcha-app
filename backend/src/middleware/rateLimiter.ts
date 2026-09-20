import rateLimit from 'express-rate-limit';
import { env } from '../config/env';

// General Auth Limiter skips successful requests so normal logins don't get locked out
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { error: 'Too many authentication attempts, please try again later.' },
});

// 42OAuth limiter redirects to /login?error= instead of raw JSON on 429
export const fortyTwoLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    const clientBase = env.FRONTEND_URL;
    res.redirect(`${clientBase}/login?error=${encodeURIComponent('Too many 42 authentication attempts. Please wait a few minutes.')}`);
  },
});
