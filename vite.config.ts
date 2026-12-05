import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    host: true,
    proxy: {
      // オンライン対戦用 WebSocket サーバー (npm run server) へ中継
      '/ws': { target: 'ws://localhost:8787', ws: true },
    },
  },
});
