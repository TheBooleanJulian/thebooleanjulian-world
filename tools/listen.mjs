// Serves the listening page to this computer only: npm run listen, then http://localhost:5190/listen/ (another port: npm run listen -- 5200).
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), port = Number(process.argv[2] ?? 5190), open = ['listen', 'dist'].map(d => join(root, d) + sep);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost'); if (pathname === '/' || pathname === '/listen') return res.writeHead(302, { location: '/listen/' }).end();
  const file = normalize(join(root, pathname.endsWith('/') ? `${pathname}index.html` : pathname)), type = TYPES[extname(file)];
  if (!type || !open.some(d => file.startsWith(d)) || !existsSync(file) || !statSync(file).isFile()) return res.writeHead(404).end('Not found');
  res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' }); createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () => console.log(`Listening page: http://localhost:${port}/listen/`));
