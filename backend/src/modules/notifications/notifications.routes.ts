import { Router, Response } from 'express';
import { requireAuth, AuthenticatedRequest } from '../../middleware/auth.middleware';
import * as notificationsService from './notifications.service';

const router = Router();
router.use(requireAuth);

function getErrorMessage(err: unknown, fallbackMessage: string): string {
  if (err instanceof Error) {
    return err.message;
  }
  return fallbackMessage;
}

// Get user notifications
router.get('/', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication token required' });
      return;
    }

    const notifications = await notificationsService.getUserNotifications(req.user.userId);
    res.json(notifications);
  } catch (err: unknown) {
    res.status(500).json({ error: getErrorMessage(err, 'Failed to fetch notifications') });
  }
});

// Mark all notifications as read
router.patch('/read', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication token required' });
      return;
    }

    await notificationsService.markNotificationsAsRead(req.user.userId);
    res.json({ message: 'Notifications marked as read' });
  } catch (err: unknown) {
    res.status(500).json({ error: getErrorMessage(err, 'Failed to update notifications') });
  }
});

export default router;
