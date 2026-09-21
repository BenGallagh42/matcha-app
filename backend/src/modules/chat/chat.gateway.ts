import { Server as HttpServer, IncomingMessage } from 'http';
import { WebSocketServer, WebSocket, RawData } from 'ws';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import * as chatService from './chat.service';
import { NotificationRow, createNotification } from '../notifications/notifications.service';

interface AuthenticatedSocket extends WebSocket {
  userId?: number;
  username?: string;
  isAlive?: boolean;
}

interface IncomingSocketPayload {
  type: string;
  recipientId?: number;
  content?: string;
}

const MESSAGE_WINDOW_MS = 20_000;
const MESSAGE_LIMIT = 10;

let chatGatewayInstance: ChatGateway | null = null;

export class ChatGateway {
  private wss: WebSocketServer;
  private clients: Map<number, Set<AuthenticatedSocket>> = new Map();
  private recentSendTimestamps: Map<number, number[]> = new Map();

  constructor(server: HttpServer) {
    this.wss = new WebSocketServer({ server, path: '/ws' });
    this.init();
    chatGatewayInstance = this;
  }

  private init() {
    this.wss.on('connection', async (ws: AuthenticatedSocket, req: IncomingMessage) => {
      if (!this.authenticateSocket(ws, req))
        return;

      await this.handleConnection(ws);

      ws.on('pong', () => { ws.isAlive = true; });
      ws.on('message', async (data: RawData) => this.routeIncomingMessage(ws, data));
      ws.on('close', async () => this.handleDisconnection(ws));
    });

    this.startHeartbeat();
  }

  private authenticateSocket(ws: AuthenticatedSocket, req: IncomingMessage): boolean {
    const queryString = req.url?.split('?')[1] || '';
    const token = new URLSearchParams(queryString).get('token');

    if (!token) {
      ws.close(4001, 'Unauthorized: Token missing');
      return false;
    }

    try {
      const decoded = jwt.verify(token, env.JWT_SECRET) as { userId: number; username: string };
      ws.userId = decoded.userId;
      ws.username = decoded.username;
      ws.isAlive = true;
      return true;
    } catch {
      ws.close(4002, 'Unauthorized: Invalid token');
      return false;
    }
  }

  private async handleConnection(ws: AuthenticatedSocket) {
    const userId = ws.userId!;

    if (!this.clients.has(userId)) {
      this.clients.set(userId, new Set());
    }

    const userSockets = this.clients.get(userId)!;
    userSockets.add(ws);

    // If this is their first active tab, mark them online
    if (userSockets.size === 1) {
      await chatService.updateUserOnlineStatus(userId, true);
      this.broadcastStatus(userId, true);
    }

    this.syncExistingUsersPresence(ws);
  }

  private async handleDisconnection(ws: AuthenticatedSocket) {
    const userId = ws.userId;
    if (!userId)
      return;

    const sockets = this.clients.get(userId);
    if (!sockets)
      return;

    sockets.delete(ws);

    // If they closed their last active tab, mark them offline
    if (sockets.size === 0) {
      this.clients.delete(userId);
      this.recentSendTimestamps.delete(userId);
      await chatService.updateUserOnlineStatus(userId, false);
      this.broadcastStatus(userId, false);
    }
  }

  private startHeartbeat() {
    setInterval(() => {
      this.wss.clients.forEach((client) => {
        const ws = client as AuthenticatedSocket;
        if (!ws.isAlive) {
          ws.terminate();
          return;
        }
        ws.isAlive = false;
        ws.ping();
      });
    }, 30_000);
  }

  private async routeIncomingMessage(ws: AuthenticatedSocket, data: RawData) {
    try {
      const payload = JSON.parse(data.toString()) as IncomingSocketPayload;

      if (payload.type === 'chat_message') {
        await this.handleChatMessage(ws, payload);
      }
    } catch {
      ws.send(JSON.stringify({ type: 'error', message: 'Invalid payload' }));
    }
  }

  private async handleChatMessage(sender: AuthenticatedSocket, payload: IncomingSocketPayload) {
    if (!sender.userId)
      return;

    const recipientId = payload.recipientId;
    const trimmedContent = payload.content?.trim();

    if (!recipientId || !trimmedContent)
      return;

    if (trimmedContent.length > 2000) {
      sender.send(JSON.stringify({ type: 'error', message: 'Message is too long (max 2000 characters)' }));
      return;
    }

    const retryAfterMs = this.isSendingTooFast(sender.userId);
    if (retryAfterMs !== null) {
      sender.send(JSON.stringify({
        type: 'error',
        code: 'rate_limited',
        retryAfterMs,
        message: 'You are sending messages too quickly. Wait a few seconds.',
      }));
      return;
    }

    const isMatched = await chatService.checkMutualMatch(sender.userId, recipientId);
    if (!isMatched) {
      sender.send(JSON.stringify({ type: 'error', message: 'You can only message mutual matches' }));
      return;
    }

    const savedMsg = await chatService.saveMessage(sender.userId, recipientId, trimmedContent);
    const messagePayload = JSON.stringify({ type: 'chat_message', message: savedMsg });

    this.sendToUser(recipientId, messagePayload);
    this.sendToUser(sender.userId, messagePayload);
    await this.notifyRecipient(sender, recipientId);
  }

  private isSendingTooFast(userId: number): number | null {
    const now = Date.now();
    const recent = (this.recentSendTimestamps.get(userId) ?? []).filter((at) => now - at < MESSAGE_WINDOW_MS);

    if (recent.length >= MESSAGE_LIMIT) {
      this.recentSendTimestamps.set(userId, recent);
      return Math.max(0, MESSAGE_WINDOW_MS - (now - recent[0]));
    }

    recent.push(now);
    this.recentSendTimestamps.set(userId, recent);
    return null;
  }

    private sendToUser(userId: number, payload: string) {
    const sockets = this.clients.get(userId);
    if (sockets) {
      sockets.forEach((ws) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(payload);
        }
      });
    }
  }

  public sendNotification(recipientId: number, notification: NotificationRow): void {
    const payload = JSON.stringify({ type: 'notification:received', notification });
    this.sendToUser(recipientId, payload);
  }

  private broadcastStatus(userId: number, isOnline: boolean) {
    const payload = JSON.stringify({ type: 'user_status', userId, isOnline });
    this.wss.clients.forEach((client) => {
      const ws = client as AuthenticatedSocket;
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(payload);
      }
    });
  }

  private syncExistingUsersPresence(newWs: AuthenticatedSocket) {
    for (const id of this.clients.keys()) {
      if (id !== newWs.userId) {
        newWs.send(JSON.stringify({ type: 'user_status', userId: id, isOnline: true }));
      }
    }
  }

  private async notifyRecipient(sender: AuthenticatedSocket, recipientId: number) {
    try {
      const notification = await createNotification(
        recipientId,
        sender.userId!,
        'message',
        `You received a message from ${sender.username || 'a user'}`
      );
      this.sendNotification(recipientId, notification);
    } catch (err) {
      console.error('Failed to process message notification:', err);
    }
  }
}

export function getChatGateway(): ChatGateway | null {
  return chatGatewayInstance;
}
