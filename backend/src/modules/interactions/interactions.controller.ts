import { Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth.middleware';
import * as interactionsService from './interactions.service';

function parseParamId(param: unknown): number {
  if (typeof param === 'number') {
    return param;
  }
  if (typeof param === 'string') {
    return parseInt(param, 10);
  }
  if (Array.isArray(param) && param.length > 0 && typeof param[0] === 'string') {
    return parseInt(param[0], 10);
  }
  return NaN;
}

function getErrorMessage(err: unknown, fallbackMessage: string): string {
  if (err instanceof Error) {
    return err.message;
  }
  return fallbackMessage;
}

export async function handleLikeUser(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const likerId = req.user!.userId;
    const likedId = parseParamId(req.params.id);
    const result = await interactionsService.likeUser(likerId, likedId);
    res.json(result);
  } catch (err: unknown) {
    res.status(400).json({ error: getErrorMessage(err, 'Failed to like user') });
  }
}

export async function handleBlockUser(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const blockerId = req.user!.userId;
    const blockedId = parseParamId(req.params.id);
    await interactionsService.blockUser(blockerId, blockedId);
    res.json({ message: 'User blocked successfully' });
  } catch (err: unknown) {
    res.status(400).json({ error: getErrorMessage(err, 'Failed to block user') });
  }
}

export async function handleReportUser(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const reporterId = req.user!.userId;
    const reportedId = parseParamId(req.params.id);

    let reportReason = 'Inappropriate behavior';
    if (req.body && typeof req.body.reason === 'string') {
      reportReason = req.body.reason;
    }

    const result = await interactionsService.reportUser(reporterId, reportedId, reportReason);
    res.json(result);
  } catch (err: unknown) {
    res.status(400).json({ error: getErrorMessage(err, 'Failed to report user') });
  }
}

export async function handleUnlikeUser(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const likerId = req.user!.userId;
    const likedId = parseParamId(req.params.id);
    if (isNaN(likedId)) {
      res.status(400).json({ error: 'Invalid user ID' });
      return;
    }
    await interactionsService.unlikeUser(likerId, likedId);
    res.json({ message: 'Like removed successfully' });
  } catch (err: unknown) {
    res.status(400).json({ error: getErrorMessage(err, 'Failed to unlike user') });
  }
}

export async function handleUnblockUser(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const blockerId = req.user!.userId;
    const blockedId = parseParamId(req.params.id);
    if (isNaN(blockedId)) {
      res.status(400).json({ error: 'Invalid user ID' });
      return;
    }
    await interactionsService.unblockUser(blockerId, blockedId);
    res.json({ message: 'User unblocked successfully' });
  } catch (err: unknown) {
    res.status(400).json({ error: getErrorMessage(err, 'Failed to unblock user') });
  }
}

export async function handleGetBlockedUsers(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const userId = req.user!.userId;
    const blockedUsers = await interactionsService.getBlockedUsers(userId);
    res.json(blockedUsers);
  } catch (err: unknown) {
    res.status(500).json({ error: 'Failed to fetch blocked users' });
  }
}
