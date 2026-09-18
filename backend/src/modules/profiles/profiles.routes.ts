import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAuth } from '../../middleware/auth.middleware';
import { uploadMiddleware } from '../../middleware/upload.middleware';
import { handleGetMyProfile, handleGetProfileById, handleUpdateProfile, handleAddPicture, handleSetAvatar, handleDeletePicture, handleGetProfileLikes, handleGetProfileViews, handleChangePassword } from './profiles.controller';

const passwordLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10 });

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
