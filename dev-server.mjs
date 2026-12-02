// Local stand-in for `vercel dev`: serves public/ and calls the api/ functions
// with the same (req, res) contract, so the dashboard can be tested offline.
//   node dev-server.mjs            -> http://127.0.0.1:3000
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import status from './api/status.js';
import keepalive from './api/keepalive.js';

const PORT = Number(process.env.PORT) || 3000;
const ROOT = fileURLToPath(new URL('./public/', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const routes = { '/api/status': status, '/api/keepalive': keepalive };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
  const query = Object.fromEntries(url.searchParams);

  const fn = routes[url.pathname];
  if (fn) {
    res.status = (code) => {
      res.statusCode = code;
      return {
        json: (body) => {
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify(body));
        },
      };
    };
    try {
      await fn({ query, headers: req.headers }, res);
    } catch (err) {
      if (!res.writableEnded) {
        res.statusCode = 500;
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ ok: false, error: String(err?.message || err) }));
      }
    }
    return;
  }

  let file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  file = normalize(file).replace(/^(\.\.[/\\])+/, '');
  try {
    const body = await readFile(join(ROOT, file));
    res.setHeader('content-type', TYPES[extname(file)] || 'application/octet-stream');
    res.end(body);
  } catch {
    res.statusCode = 404;
    res.setHeader('content-type', 'text/plain');
    res.end('not found');
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[dashboard] http://127.0.0.1:${PORT}`);
});
