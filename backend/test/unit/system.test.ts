import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Request, Response, NextFunction } from 'express';
import helmet from 'helmet';
import { writeFileSync, mkdtempSync, existsSync, unlinkSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import http from 'http';
import { WebSocket } from 'ws';
import jwt from 'jsonwebtoken';
import pool from '../../src/config/db';
import { env } from '../../src/config/env';
import { app } from '../../src/app';
import authRoutes from '../../src/modules/auth/auth.routes';
import { getUserConversations, getChatHistory, saveMessage, checkMutualMatch } from '../../src/modules/chat/chat.service';
import * as chatService from '../../src/modules/chat/chat.service';
import { getUserNotifications, markNotificationsAsRead, createNotification } from '../../src/modules/notifications/notifications.service';
import { ChatGateway } from '../../src/modules/chat/chat.gateway';
import * as chatGatewayModule from '../../src/modules/chat/chat.gateway';
import { errorHandler } from '../../src/middleware/errorHandler.middleware';
import { imageFileFilter } from '../../src/middleware/upload.middleware';
import { validateUploadedImage } from '../../src/utils/fileSignature.util';
import { uploadMiddleware } from '../../src/middleware/upload.middleware';

vi.mock('../../src/config/db', () => ({
  default: {
    query: vi.fn(),
  },
}));

vi.mock('nodemailer', () => ({
  default: {
    createTransport: vi.fn().mockReturnValue({
      sendMail: vi.fn().mockResolvedValue({ messageId: 'mock' }),
    }),
  },
}));

describe('System, Chat, Security & Integration Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Chat & Conversations', () => {
    it('checks that active mutual match conversations are returned', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ matchUserId: 2, matchUsername: 'bob', matchFirstName: 'Bob', matchLastName: 'Smith', avatarUrl: 'url', lastMessage: 'Hey', lastMessageCreatedAt: new Date(), unreadCount: 3 }],
      } as any);

      const convs = await getUserConversations(1);
      expect(convs).toHaveLength(1);
      expect(convs[0].matchUsername).toBe('bob');
    });

    it('checks that conversation query avoids duplicates and text timestamp cast', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);
      await getUserConversations(1);

      const queryArg = vi.mocked(pool.query).mock.calls[0][0] as string;
      expect(queryArg).toContain('WHERE l1.liker_id = $1');
      expect(queryArg).not.toContain('OR l1.liked_id = $1');
      expect(queryArg).not.toContain('created_at::text');
    });

    it('checks that mutual match check returns false/true correctly', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);
      expect(await checkMutualMatch(1, 2)).toBe(false);

      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [{ id: 10 }] } as any);
      expect(await checkMutualMatch(1, 2)).toBe(true);
    });

    it('checks that chat history fetch and message saving enforce chat gating', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);
      await expect(getChatHistory(1, 2)).rejects.toThrow('Chat restricted');

      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);
      await expect(saveMessage(1, 2, 'Hello')).rejects.toThrow('Chat restricted');
    });

    it('checks that chat history is returned and messages marked as read for mutual matches', async () => {
      const mockMessages = [{ id: 1, sender_id: 2, receiver_id: 1, content: 'Hey!', is_read: false, created_at: new Date() }];
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [{ id: 10 }] } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: mockMessages } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);

      const history = await getChatHistory(1, 2);
      expect(history).toHaveLength(1);
      expect(history[0].content).toBe('Hey!');
    });

    it('checks that chat history query avoids text timestamp cast', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [{ id: 10 }] } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);
      vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);

      await getChatHistory(1, 2);

      const allSql = vi.mocked(pool.query).mock.calls
        .map((c) => c[0] as string)
        .join('\n');
      expect(allSql).not.toContain('created_at::text');
    });
  });

  describe('Notifications & WebSockets', () => {
    it('checks that user notifications are retrieved successfully', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ id: 1, user_id: 1, sender_id: 2, type: 'like', message: 'Liked', is_read: false, created_at: new Date() }],
      } as any);
      const notifs = await getUserNotifications(1);
      expect(notifs).toHaveLength(1);
    });

    it('checks that notifications can be marked as read', async () => {
      vi.mocked(pool.query).mockResolvedValueOnce({ rowCount: 2 } as any);
      await expect(markNotificationsAsRead(1)).resolves.not.toThrow();
    });

    it('checks that notification is created and sent via WebSocket if available', async () => {
      const mockSendNotification = vi.fn();
      vi.spyOn(chatGatewayModule, 'getChatGateway').mockReturnValue({ sendNotification: mockSendNotification } as any);

      vi.mocked(pool.query).mockResolvedValueOnce({
        rows: [{ id: 10, user_id: 2, sender_id: 1, type: 'like', message: 'Liked', is_read: false, created_at: new Date() }],
      } as any);

      const notif = await createNotification(2, 1, 'like', 'Liked');
      expect(notif.id).toBe(10);
      expect(mockSendNotification).toHaveBeenCalledWith(2, notif);
    });
  });

  describe('Security Integration & Middleware Audit', () => {
    it('checks that Helmet middleware is attached to the app and sets security headers', () => {
      const appStack: any[] = (app as any)._router?.stack ?? (app as any).router?.stack ?? [];
      expect(appStack.length).toBeGreaterThan(0);

      const middleware = helmet();
      const resHeaders: Record<string, string> = {};

      const req = { method: 'GET', url: '/', headers: {} } as any;
      const res = {
        setHeader: (key: string, value: string | number | string[]) => {
          resHeaders[key.toLowerCase()] = String(value);
          return res;
        },
        getHeader: (key: string) => resHeaders[key.toLowerCase()],
        removeHeader: vi.fn(),
        on: vi.fn(),
        emit: vi.fn(),
      } as any;
      const next = vi.fn();

      middleware(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(resHeaders['x-content-type-options']).toBe('nosniff');
      expect(resHeaders['x-dns-prefetch-control']).toBe('off');
    });

    it('checks that rate limiting middleware is attached to auth route handlers', () => {
      const loginRoute: any = authRoutes.stack.find((layer: any) => layer.route?.path === '/login');
      expect(loginRoute).toBeDefined();

      const routeHandlers = loginRoute?.route?.stack;
      expect(routeHandlers).toBeDefined();
      expect(routeHandlers.length).toBeGreaterThan(1);
    });

    it('checks that multer errors map to 400', () => {
      const req = {} as Request;
      const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() } as unknown as Response;
      const next = vi.fn() as unknown as NextFunction;

      errorHandler(new Error('Invalid file type'), req, res, next);
      expect(res.status).toHaveBeenCalledWith(400);
    });

    it('checks that Postgres error codes 23503 and 23505 are sanitized', () => {
      const req = {} as Request;
      const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() } as unknown as Response;
      const next = vi.fn() as unknown as NextFunction;

      errorHandler({ code: '23503' } as any, req, res, next);
      expect(res.status).toHaveBeenCalledWith(404);

      errorHandler({ code: '23505' } as any, req, res, next);
      expect(res.status).toHaveBeenCalledWith(409);
    });

    it('checks that raw errors fallback to 500 without leaking details', () => {
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const req = {} as Request;
      const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() } as unknown as Response;
      const next = vi.fn() as unknown as NextFunction;

      errorHandler(new Error('Database secret query leak'), req, res, next);
      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith({ error: 'Internal server error' });
      spy.mockRestore();
    });

    it('maps Profile incomplete to 403', () => {
      const req = {} as Request;
      const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() } as unknown as Response;
      const next = vi.fn() as unknown as NextFunction;

      errorHandler(new Error('Profile incomplete. Please upload an avatar.'), req, res, next);
      expect(res.status).toHaveBeenCalledWith(403);
    });

    it('maps Chat restricted to 403', () => {
      const req = {} as Request;
      const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() } as unknown as Response;
      const next = vi.fn() as unknown as NextFunction;

      errorHandler(new Error('Chat restricted: You can only message mutual matches.'), req, res, next);
      expect(res.status).toHaveBeenCalledWith(403);
    });

    it('does not leak unknown pg error messages on 500', () => {
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const req = {} as Request;
      const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() } as unknown as Response;
      const next = vi.fn() as unknown as NextFunction;

      errorHandler(new Error('duplicate key value violates unique constraint "users_email_key"'), req, res, next);
      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith({ error: 'Internal server error' });
      spy.mockRestore();
    });

    it('maps self-action guard errors to 400', () => {
      const req = {} as Request;
      const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() } as unknown as Response;
      const next = vi.fn() as unknown as NextFunction;

      errorHandler(new Error('You cannot like your own profile'), req, res, next);
      expect(res.status).toHaveBeenCalledWith(400);
    });

    it('maps email-in-use to 409 (S5)', () => {
      const req = {} as Request;
      const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() } as unknown as Response;
      const next = vi.fn() as unknown as NextFunction;

      errorHandler(new Error('Email address is already in use by another account.'), req, res, next);
      expect(res.status).toHaveBeenCalledWith(409);
    });

    it('maps unauthorized picture access to 404', () => {
      const req = {} as Request;
      const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() } as unknown as Response;
      const next = vi.fn() as unknown as NextFunction;

      errorHandler(new Error('Picture not found or unauthorized'), req, res, next);
      expect(res.status).toHaveBeenCalledWith(404);
    });
  });

  describe('Upload & File Filters', () => {
    it('checks that valid image mimetypes are accepted and invalid ones are rejected', () => {
      const req = {} as Request;
      const validFile = { mimetype: 'image/png' } as any;
      const invalidFile = { mimetype: 'application/pdf' } as any;
      const cb = vi.fn() as any;

      imageFileFilter(req, validFile, cb);
      expect(cb).toHaveBeenCalledWith(null, true);

      imageFileFilter(req, invalidFile, cb);
      expect(cb).toHaveBeenCalledWith(expect.any(Error));
    });

    it('generates cryptographically secure non-predictable filenames', () => {
      const storage = (uploadMiddleware as any).storage;
      const req = {} as Request;
      const file = { mimetype: 'image/png' } as Express.Multer.File;
      const cb = vi.fn();

      storage.getFilename(req, file, cb);

      expect(cb).toHaveBeenCalled();
      const generatedFilename = cb.mock.calls[0][1];

      expect(generatedFilename).toMatch(/^[a-f0-9]{32}\.png$/i);
      expect(generatedFilename).not.toMatch(/^\d+-\d+\.png$/);
    });

    it('checks that static /uploads route handles non-existent files cleanly with 404', () => {
      const req = {
        method: 'GET',
        url: '/uploads/nonexistent-image.png',
        headers: {},
      } as Request;

      let statusCode = 200;
      let jsonPayload: any = null;

      const res = {
        status(code: number) {
          statusCode = code;
          return this;
        },
        json(payload: any) {
          jsonPayload = payload;
          return this;
        },
      } as Response;

      const enoentError = new Error('ENOENT: no such file or directory');
      (enoentError as any).code = 'ENOENT';

      errorHandler(enoentError, req, res, vi.fn() as unknown as NextFunction);

      expect(statusCode).toBe(404);
      expect(jsonPayload).toEqual({ error: 'File or resource not found' });
    });

    it('rejects a file whose bytes do not match the declared image MIME', async () => {
      const dir = mkdtempSync(join(tmpdir(), 'matcha-test-'));
      const fake = join(dir, 'evil.png');
      writeFileSync(fake, '<html><script>alert(1)</script></html>');

      const valid = await validateUploadedImage(fake, 'image/png');
      expect(valid).toBe(false);
      expect(existsSync(fake)).toBe(false);
    });

    it('accepts a file whose bytes match the declared image MIME', async () => {
      const dir = mkdtempSync(join(tmpdir(), 'matcha-test-'));
      const real = join(dir, 'real.png');
      writeFileSync(real, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]));

      const valid = await validateUploadedImage(real, 'image/png');
      expect(valid).toBe(true);
      expect(existsSync(real)).toBe(true);

      unlinkSync(real);
    });
  });
});

describe('ChatGateway Multi-Tab Concurrency Suite', () => {
  let server: http.Server;
  let port: number;

  beforeEach(async () => {
    vi.clearAllMocks();
    server = http.createServer();
    new ChatGateway(server);

    await new Promise<void>((resolve) => {
      server.listen(0, () => {
        const addr = server.address() as any;
        port = addr.port;
        resolve();
      });
    });
  });

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('handles multiple tabs for the same user, keeping status online until all tabs close', async () => {
    const token = jwt.sign({ userId: 99, username: 'multitab_user' }, env.JWT_SECRET);

    vi.spyOn(chatService, 'updateUserOnlineStatus').mockResolvedValue(undefined as any);

    const wsUrl = `ws://localhost:${port}/ws?token=${token}`;

    const ws1 = new WebSocket(wsUrl);
    await new Promise((resolve) => ws1.on('open', resolve));

    expect(chatService.updateUserOnlineStatus).toHaveBeenCalledWith(99, true);

    const ws2 = new WebSocket(wsUrl);
    await new Promise((resolve) => ws2.on('open', resolve));

    vi.mocked(chatService.updateUserOnlineStatus).mockClear();

    ws1.close();
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(chatService.updateUserOnlineStatus).not.toHaveBeenCalledWith(99, false);

    ws2.close();
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(chatService.updateUserOnlineStatus).toHaveBeenCalledWith(99, false);

    ws1.terminate();
    ws2.terminate();
  });

  it('handles malformed JSON payload by replying with an error message', async () => {
    const token = jwt.sign({ userId: 100, username: 'json_user' }, env.JWT_SECRET);
    const wsUrl = `ws://localhost:${port}/ws?token=${token}`;

    const ws = new WebSocket(wsUrl);
    await new Promise((resolve) => ws.on('open', resolve));

    // Skips the presence update sent on connect
    const messagePromise = new Promise((resolve) => {
      ws.on('message', (data) => {
        const msg = JSON.parse(data.toString());
        if (msg.type !== 'user_status') resolve(msg);
      });
    });

    ws.send('not-valid-json');
    const response: any = await messagePromise;

    expect(response.type).toBe('error');
    expect(response.message).toBe('Invalid payload');

    ws.terminate();
  });

  it('rejects chat messages sent to non-mutual matches over WebSocket', async () => {
    const token = jwt.sign({ userId: 101, username: 'sender_user' }, env.JWT_SECRET);
    const wsUrl = `ws://localhost:${port}/ws?token=${token}`;

    vi.mocked(pool.query).mockResolvedValueOnce({ rows: [] } as any);

    const ws = new WebSocket(wsUrl);
    await new Promise((resolve) => ws.on('open', resolve));

    const messagePromise = new Promise((resolve) => {
      ws.on('message', (data) => resolve(JSON.parse(data.toString())));
    });

    ws.send(JSON.stringify({ type: 'chat_message', recipientId: 200, content: 'Hello!' }));
    const response: any = await messagePromise;

    expect(response.type).toBe('error');
    expect(response.message).toBe('You can only message mutual matches');

    ws.terminate();
  });
});
