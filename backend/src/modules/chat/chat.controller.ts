import { Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth.middleware';
import { parseParamId } from '../../utils/parseParamId.util';
import * as chatService from './chat.service';

export async function handleGetChatHistory(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = req.user!.userId;

  const otherUserId = parseParamId(req.params.userId);
  if (isNaN(otherUserId)) {
    res.status(400).json({ error: 'Invalid user ID' });
    return;
  }

  const messages = await chatService.getChatHistory(userId, otherUserId);
  res.json(messages);
}

export async function handleGetConversations(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = req.user!.userId;
  const conversations = await chatService.getUserConversations(userId);
  res.json(conversations);
}
