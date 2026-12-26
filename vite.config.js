import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { attachApi } from './server/api.mjs';

// Mounts the secure server-side API on the dev server, so /api works in dev and prod.
function apiPlugin() {
  return {
    name: 'sanctuary-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url || !req.url.startsWith('/api')) return next();
        attachApi(req, res);
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), apiPlugin()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    hmr: process.env.DISABLE_HMR === 'true' ? false : undefined,
  },
  preview: { host: '0.0.0.0', port: 3000, allowedHosts: true },
  build: { outDir: 'dist', sourcemap: false },
});
