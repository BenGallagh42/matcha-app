import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAuth, AuthenticatedRequest } from '../../middleware/auth.middleware';
import { uploadMiddleware } from '../../middleware/upload.middleware';
import { handleGetMyProfile, handleGetProfileById, handleUpdateProfile, handleAddPicture, handleSetAvatar, handleDeletePicture, handleGetProfileLikes, handleGetProfileViews, handleChangePassword } from './profiles.controller';

// Keyed by account, not by IP: behind the dev proxy every request arrives from
// the same address, so an IP limit would let one person lock out everyone else.
const PASSWORD_WINDOW_MINUTES = 15;
const passwordLimiter = rateLimit({
  windowMs: PASSWORD_WINDOW_MINUTES * 60 * 1000,
  limit: 10,
  keyGenerator: (req) => String((req as AuthenticatedRequest).user?.userId ?? 'anonymous'),
  // Derived from the window so the wording cannot drift away from the real wait.
  message: {
    error: `Too many password attempts. Try again in ${PASSWORD_WINDOW_MINUTES} minutes.`,
  },
});

const router = Router();

// Protect all profile endpoints with JWT authentication
router.use(requireAuth);

// Profile Details CRUD
router.get('/me', handleGetMyProfile);
router.put('/me', handleUpdateProfile);
router.get('/:userId', handleGetProfileById);

// Photo Management Endpoints
router.post('/me/pictures', uploadMiddleware.single('picture'), handleAddPicture);
router.put('/me/pictures/:id/avatar', handleSetAvatar);
router.delete('/me/pictures/:id', handleDeletePicture);

// Throttled: this is the one authenticated endpoint that checks a password, so
// it is the one place a borrowed session could be used to guess the real one.
router.put('/me/password', passwordLimiter, handleChangePassword);

router.get('/me/views', requireAuth, handleGetProfileViews);
router.get('/me/likes', requireAuth, handleGetProfileLikes);

export default router;
