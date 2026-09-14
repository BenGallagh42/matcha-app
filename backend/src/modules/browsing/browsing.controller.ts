import { Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth.middleware';
import * as browsingService from './browsing.service';

export async function handleGetMatchCandidates(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = req.user!.userId;
  const candidates = await browsingService.getBrowsingCandidates(userId, req.query);
  res.json(candidates);
}

export async function handleSearchCandidates(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = req.user!.userId;
  const candidates = await browsingService.searchBrowsingCandidates(userId, req.query);
  res.json(candidates);
}
