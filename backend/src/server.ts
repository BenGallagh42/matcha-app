import http from 'http';
import { app } from './app';
import { env } from './config/env';
import { ChatGateway } from './modules/chat/chat.gateway';
import pool from './config/db';

const server = http.createServer(app);

new ChatGateway(server);

async function startServer() {
  try {
    await pool.query('UPDATE profiles SET is_online = FALSE');
    console.log('Reset all user online statuses to offline on startup.');
  } catch (err) {
    console.error('Failed to reset online statuses on startup:', err);
  }

  // server.listen(env.PORT, () => {
  server.listen(Number(env.PORT), '0.0.0.0', () => {
    console.log(`Matcha backend listening on port ${env.PORT}`);
  });
}

startServer();
