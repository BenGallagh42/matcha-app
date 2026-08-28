import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.middleware';
import { handleLikeUser, handleUnlikeUser, handleBlockUser, handleUnblockUser, handleGetBlockedUsers, handleReportUser } from './interactions.controller';

const router = Router();
router.use(requireAuth);

router.post('/like/:id', handleLikeUser);
router.delete('/like/:id', handleUnlikeUser);
router.post('/block/:id', handleBlockUser);
router.delete('/block/:id', handleUnblockUser);
router.get('/blocks', handleGetBlockedUsers);
router.post('/report/:id', handleReportUser);

export default router;
