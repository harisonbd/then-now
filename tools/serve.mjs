// Small local test server: serves this folder at http://localhost:8642/then-now/ (same path as on GitHub Pages).
// Run: D:\dev\node-v24.21.0-win-x64\node.exe tools/serve.mjs
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

const root = resolve('.'), PORT = 8642;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };
createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (!path.startsWith('/then-now/')) { res.writeHead(302, { Location: '/then-now/' }); return res.end(); }
  let f = resolve(root, '.' + path.slice('/then-now'.length));
  if (!(f + sep).startsWith(root + sep) && f !== root) { res.writeHead(403); return res.end(); }
  if (path.endsWith('/')) f = resolve(f, 'index.html');
  try {
    const body = await readFile(f);
    res.writeHead(200, { 'Content-Type': TYPES[extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(body);
  } catch { res.writeHead(404); res.end('not found'); }
}).listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}/then-now/`));
