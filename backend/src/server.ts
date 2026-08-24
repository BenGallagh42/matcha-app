import http from 'http';
import { app } from './app';
import { env } from './config/env';
import { ChatGateway } from './modules/chat/chat.gateway';

const server = http.createServer(app);

// Initialize WebSockets
new ChatGateway(server);

server.listen(env.PORT, () => {
  console.log(`🚀 Matcha backend listening on port ${env.PORT}`);
});
