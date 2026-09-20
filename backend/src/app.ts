import express from 'express';
import path from 'path';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser'; // 1. Import cookie-parser
import { env } from './config/env';
import authRoutes from './modules/auth/auth.routes';
import profilesRoutes from './modules/profiles/profiles.routes';
import browsingRoutes from './modules/browsing/browsing.routes';
import interactionsRoutes from './modules/interactions/interactions.routes';
import chatRoutes from './modules/chat/chat.routes';
import notificationsRoutes from './modules/notifications/notifications.routes';
import { errorHandler } from './middleware/errorHandler.middleware';
import tagsRouter from './routes/tags.routes';

export const app = express();

// Handle global middleware configuration
app.use(helmet());
app.use(cors({ origin: env.FRONTEND_URL, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser()); // 2. Register cookie-parser so req.cookies is populated!

// Handle serving uploaded profile pictures statically
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Handle health check endpoint requests
app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

// Handle mounting feature module routes
app.use('/api/auth', authRoutes);
app.use('/api/profiles', profilesRoutes);
app.use('/api/browsing', browsingRoutes);
app.use('/api/interactions', interactionsRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/tags', tagsRouter);

// Handle unmatched routes with a 404 response
app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Handle centralized application errors (must be last)
app.use(errorHandler);
