import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { handleRegister, handleVerifyEmail, handleLogin, handleRequestPasswordReset, handleConfirmPasswordReset } from './auth.controller';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later.' },
});

router.post('/register', authLimiter, handleRegister);
router.get('/verify-email', handleVerifyEmail);
router.post('/login', authLimiter, handleLogin);
router.post('/request-password-reset', authLimiter, handleRequestPasswordReset);
router.post('/confirm-password-reset', authLimiter, handleConfirmPasswordReset);

export default router;
