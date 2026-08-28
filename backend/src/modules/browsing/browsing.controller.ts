import { Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth.middleware';
import * as browsingService from './browsing.service';

export async function handleGetMatchCandidates(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const userId = req.user!.userId;
    const candidates = await browsingService.getBrowsingCandidates(userId, req.query);
    res.json(candidates);
  } catch (err: unknown) {
    let errorMessage = 'Failed to fetch match candidates';

    if (err instanceof Error) {
      errorMessage = err.message;
    }

    res.status(400).json({ error: errorMessage });
  }
}

export async function handleSearchCandidates(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const userId = req.user!.userId;
    const candidates = await browsingService.searchBrowsingCandidates(userId, req.query);
    res.json(candidates);
  } catch (err: unknown) {
    let errorMessage = 'Failed to search candidates';

    if (err instanceof Error) {
      errorMessage = err.message;
    }

    res.status(400).json({ error: errorMessage });
  }
}
