import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.middleware';
import { handleGetMatchCandidates } from './browsing.controller';

const router = Router();

router.use(requireAuth);

router.get('/match', handleGetMatchCandidates);

export default router;
