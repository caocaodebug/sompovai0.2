// Production server: serves the built front end and the /api routes on port 3000.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachApi } from './api.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT || 3000);

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.ico': 'image/x-icon',
};

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api')) return attachApi(req, res);
  let filePath = path.normalize(path.join(DIST, decodeURIComponent(url.pathname)));
  if (!filePath.startsWith(DIST)) { res.statusCode = 403; return res.end('Forbidden'); }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) filePath = path.join(DIST, 'index.html');
  const ext = path.extname(filePath).toLowerCase();
  res.setHeader('content-type', TYPES[ext] || 'application/octet-stream');
  res.setHeader('x-content-type-options', 'nosniff');
  if (ext === '.html') res.setHeader('cache-control', 'no-cache');
  fs.createReadStream(filePath).pipe(res);
}).listen(PORT, '0.0.0.0', () => console.log(`Study Sanctuary running on http://localhost:${PORT}`));
