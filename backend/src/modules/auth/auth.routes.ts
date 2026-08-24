import { Router } from 'express';
import { handleRegister, handleVerifyEmail, handleLogin, handleRequestPasswordReset, handleConfirmPasswordReset } from './auth.controller';

const router = Router();

router.post('/register', handleRegister);
router.get('/verify-email', handleVerifyEmail);
router.post('/login', handleLogin);
router.post('/request-password-reset', handleRequestPasswordReset);
router.post('/confirm-password-reset', handleConfirmPasswordReset);

export default router;
