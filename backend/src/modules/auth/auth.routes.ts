import { Router } from 'express';
import { authLimiter, fortyTwoLimiter } from '../../middleware/rateLimiter';
import {
  handleRegister,
  handleVerifyEmail,
  handleLogin,
  handleRequestPasswordReset,
  handleConfirmPasswordReset,
  redirectTo42,
  handle42Callback
} from './auth.controller';

const router = Router();

router.post('/register', authLimiter, handleRegister);
router.get('/verify-email', handleVerifyEmail);
router.post('/login', authLimiter, handleLogin);
router.post('/request-password-reset', authLimiter, handleRequestPasswordReset);
router.post('/confirm-password-reset', authLimiter, handleConfirmPasswordReset);

// 42OAuth
router.get('/42', fortyTwoLimiter, redirectTo42);
router.get('/42/callback', fortyTwoLimiter, handle42Callback);

export default router;
