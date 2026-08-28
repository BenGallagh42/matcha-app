import { Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth.middleware';
import * as chatService from './chat.service';

export async function handleGetChatHistory(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const userId = req.user!.userId;

    let rawParam = req.params.userId;
    if (Array.isArray(rawParam)) {
      rawParam = rawParam[0];
    }

    const otherUserId = parseInt(rawParam, 10);

    if (isNaN(otherUserId)) {
      res.status(400).json({ error: 'Invalid user ID' });
      return;
    }

    const messages = await chatService.getChatHistory(userId, otherUserId);
    res.json(messages);
  } catch (err: unknown) {
    let errorMessage = 'Failed to fetch chat history';

    if (err instanceof Error) {
      errorMessage = err.message;
    }

    res.status(400).json({ error: errorMessage });
  }
}

export async function handleGetConversations(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const userId = req.user!.userId;
    const conversations = await chatService.getUserConversations(userId);
    res.json(conversations);
  } catch (err: unknown) {
    res.status(500).json({ error: 'Failed to fetch user conversations' });
  }
}
