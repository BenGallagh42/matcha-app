import { Server as HttpServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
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

let chatGatewayInstance: ChatGateway | null = null;

/** A burst of a few lines in a row is normal; a hundred in two seconds is not. */
const MESSAGE_WINDOW_MS = 20_000;
const MESSAGE_LIMIT = 10;

export class ChatGateway {
  private wss: WebSocketServer;
  private clients: Map<number, Set<AuthenticatedSocket>> = new Map();
  /**
   * Timestamps only - no message content. Per account, this answers "how many
   * messages in the last few seconds" for the rate limit below.
   */
  private recentSendTimestamps: Map<number, number[]> = new Map();

  constructor(server: HttpServer) {
    this.wss = new WebSocketServer({ server, path: '/ws' });
    this.init();
    chatGatewayInstance = this;
  }

  private init() {
    this.wss.on('connection', async (ws: AuthenticatedSocket, req) => {
      let queryString = '';
      if (req.url) {
        const parts = req.url.split('?');
        if (parts.length > 1) {
          queryString = parts[1];
        }
      }

      const urlParams = new URLSearchParams(queryString);
      const token = urlParams.get('token');

      if (!token) {
        ws.close(4001, 'Unauthorized: Token missing');
        return;
      }

      try {
        const decoded = jwt.verify(token, env.JWT_SECRET) as { userId: number; username: string };
        ws.userId = decoded.userId;
        ws.username = decoded.username;
        ws.isAlive = true;

        if (!this.clients.has(ws.userId)) {
          this.clients.set(ws.userId, new Set());
        }
        const userSockets = this.clients.get(ws.userId)!;
        userSockets.add(ws);

        if (userSockets.size === 1) {
          await chatService.updateUserOnlineStatus(ws.userId, true);
          this.broadcastStatus(ws.userId, true);
        }

        // Tell the newcomer who is already connected. Without this they only learn
        // about people whose state changes after they arrive, so anyone already
        // online stays offline on their screen forever.
        for (const id of this.clients.keys()) {
          if (id !== ws.userId) {
            ws.send(JSON.stringify({ type: 'user_status', userId: id, isOnline: true }));
          }
        }

        ws.on('pong', () => {
          ws.isAlive = true;
        });

        ws.on('message', async (data) => {
          try {
            const payload = JSON.parse(data.toString()) as IncomingSocketPayload;
            await this.handleMessage(ws, payload);
          } catch {
            ws.send(JSON.stringify({ type: 'error', message: 'Invalid payload' }));
          }
        });

        ws.on('close', async () => {
          if (ws.userId) {
            const sockets = this.clients.get(ws.userId);
            if (sockets) {
              sockets.delete(ws);

              if (sockets.size === 0) {
                this.clients.delete(ws.userId);
                // Drops their rate-limit timestamps, not their messages: those
                // live in the database and are untouched.
                this.recentSendTimestamps.delete(ws.userId);
                await chatService.updateUserOnlineStatus(ws.userId, false);
                this.broadcastStatus(ws.userId, false);
              }
            }
          }
        });
      } catch {
        ws.close(4002, 'Unauthorized: Invalid token');
      }
    });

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
    }, 30000);
  }

  /**
   * Sliding window over the last few seconds, per account rather than per socket
   * so opening a second tab does not double the allowance.
   */
  private isSendingTooFast(userId: number): number | null {
    const now = Date.now();
    const recent = (this.recentSendTimestamps.get(userId) ?? []).filter((at) => now - at < MESSAGE_WINDOW_MS);

    if (recent.length >= MESSAGE_LIMIT) {
      this.recentSendTimestamps.set(userId, recent);
      // How long until the oldest send leaves the window and a slot frees up.
      return Math.max(0, MESSAGE_WINDOW_MS - (now - recent[0]));
    }

    recent.push(now);
    this.recentSendTimestamps.set(userId, recent);
    return null;
  }

  private async handleMessage(sender: AuthenticatedSocket, payload: IncomingSocketPayload) {
    const { type, recipientId, content } = payload;

    if (type === 'chat_message') {
      if (sender.userId) {
        let trimmedContent = '';
        if (content) {
          trimmedContent = content.trim();
        }

        if (!recipientId || !trimmedContent) {
          return;
        }

        if (trimmedContent.length > 2000) {
          sender.send(
            JSON.stringify({
              type: 'error',
              message: 'Message is too long (max 2000 characters',
            })
          );
          return;
        }

        const retryAfterMs = this.isSendingTooFast(sender.userId);
        if (retryAfterMs !== null) {
          // The code lets the client tell this apart from other refusals, and the
          // delay lets it hold the composer for exactly as long as it needs to.
          sender.send(
            JSON.stringify({
              type: 'error',
              code: 'rate_limited',
              retryAfterMs,
              message: 'You are sending messages too quickly. Wait a few seconds.',
            })
          );
          return;
        }

        const isMatched = await chatService.checkMutualMatch(sender.userId, recipientId);
        if (!isMatched) {
          sender.send(JSON.stringify({ type: 'error', message: 'You can only message mutual matches' }));
          return;
        }

        const savedMsg = await chatService.saveMessage(sender.userId, recipientId, trimmedContent);
        const messagePayload = JSON.stringify({ type: 'chat_message', message: savedMsg });

        // Broadcast message to all active tabs of the recipient
        const recipientSockets = this.clients.get(recipientId);
        if (recipientSockets) {
          recipientSockets.forEach((recipientWs) => {
            if (recipientWs.readyState === WebSocket.OPEN) {
              recipientWs.send(messagePayload);
            }
          });
        }

        // Broadcast message to all active tabs of the sender
        const senderSockets = this.clients.get(sender.userId);
        if (senderSockets) {
          senderSockets.forEach((senderWs) => {
            if (senderWs.readyState === WebSocket.OPEN) {
              senderWs.send(messagePayload);
            }
          });
        }

        try {
          const notification = await createNotification(
            recipientId,
            sender.userId,
            'message',
            `You received a message from ${sender.username || 'a user'}`
          );
          this.sendNotification(recipientId, notification);
        } catch (err) {
          console.error('Failed to process message notification:', err);
        }
      }
    }
  }

  public sendNotification(recipientId: number, notification: NotificationRow): void {
    const recipientSockets = this.clients.get(recipientId);
    if (recipientSockets) {
      const payload = JSON.stringify({ type: 'notification:received', notification });
      recipientSockets.forEach((ws) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(payload);
        }
      });
    }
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
}

export function getChatGateway(): ChatGateway | null {
  return chatGatewayInstance;
}
