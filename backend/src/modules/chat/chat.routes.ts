import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.middleware';
import { handleGetChatHistory } from './chat.controller';

const router = Router();
router.use(requireAuth);

router.get('/history/:userId', handleGetChatHistory);

export default router;
