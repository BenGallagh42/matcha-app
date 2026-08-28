import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.middleware';
import { handleGetChatHistory, handleGetConversations } from './chat.controller';

const router = Router();
router.use(requireAuth);

router.get('/history/:userId', handleGetChatHistory);
router.get('/conversations', requireAuth, handleGetConversations);

export default router;
