import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const here = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, path.join(here, '..'), '');
  const api = `http://localhost:${env.PORT || 4000}`;
  return {
    plugins: [react(), tailwindcss()],
    envDir: path.join(here, '..'),
    resolve: { alias: { '@': path.join(here, 'src') } },
    server: {
      port: 5173,
      strictPort: true,
      // The browser talks to one address, so sign-in cookies just work.
      proxy: {
        '/api': { target: api, changeOrigin: false },
        '/socket.io': { target: api, ws: true, changeOrigin: false },
      },
    },
    build: { target: 'es2022', chunkSizeWarningLimit: 700 },
  };
});
