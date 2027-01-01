// Local preview that applies the same _headers as Cloudflare Pages.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../public', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
const port = Number(process.env.PORT) || 8080;
createServer(async (req, res) => {
  try {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    const body = await readFile(join(root, path === '/' ? 'index.html' : path));
    const headers = (await readFile(join(root, '_headers'), 'utf8')).split('\n').filter((l) => l.startsWith('  ')).map((l) => l.trim().split(/:\s(.*)/s).slice(0, 2));
    res.writeHead(200, { ...Object.fromEntries(headers), 'Content-Type': TYPES[extname(path)] || TYPES['.html'] }).end(body);
  } catch { res.writeHead(404, { 'Content-Type': TYPES['.html'] }).end(await readFile(join(root, '404.html'))); }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
