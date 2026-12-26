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

const previewHost = process.env.PREVIEW_HOST || process.env.__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS;

export default defineConfig({
  plugins: [react(), apiPlugin()],
  server: { host: '0.0.0.0', port: 3000, ...(previewHost ? { allowedHosts: [previewHost] } : {}) },
  preview: { host: '0.0.0.0', port: 3000 },
  build: { outDir: 'dist', sourcemap: false },
});
