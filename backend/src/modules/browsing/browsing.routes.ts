import { Router } from 'express';
import { handleGetMatchCandidates, handleSearchCandidates } from './browsing.controller';
import { requireAuth } from '../../middleware/auth.middleware';

const router = Router();

router.get('/candidates', requireAuth, handleGetMatchCandidates);
router.get('/search', requireAuth, handleSearchCandidates);

export default router;
