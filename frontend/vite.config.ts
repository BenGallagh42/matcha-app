import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

// Where the dev server forwards API / upload / websocket traffic.
// Inside Docker the backend container is reachable by its service name ("backend"),
// so docker-compose passes VITE_PROXY_TARGET=http://backend:5000 via the root .env.
// Running `npm run dev` outside Docker falls back to localhost.
const proxyTarget = process.env.VITE_PROXY_TARGET ?? 'http://localhost:5000';

export default defineConfig({
  plugins: [react(), tailwindcss()],

  resolve: {
    // Keep in sync with "paths" in tsconfig.json.
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },

  optimizeDeps: {
    // MapLibre loads its tile parser as a Web Worker. Vite's dev pre-bundling
    // rewrites it into a file the browser cannot fetch, so the worker never
    // starts, no tile is ever requested and the map stays blank without an error.
    exclude: ['maplibre-gl'],
  },

  server: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,

    // Proxying means the browser only ever talks to localhost:3000.
    // Same-origin requests => no CORS in development, and cookies/headers behave predictably.
    proxy: {
      '/api': { target: proxyTarget, changeOrigin: true },
      '/uploads': { target: proxyTarget, changeOrigin: true },
      // ws: true is required for the WebSocket upgrade handshake to pass through.
      '/ws': { target: proxyTarget, ws: true, changeOrigin: true },
    },
  },
});
