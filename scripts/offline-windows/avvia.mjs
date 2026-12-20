import { spawn } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOST = '127.0.0.1';
const PORT = 4210;
const origin = `http://${HOST}:${PORT}`;
const publicDir = fileURLToPath(new URL('./app', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png',
  '.ico': 'image/x-icon', '.svg': 'image/svg+xml', '.ttf': 'font/ttf',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.pdf': 'application/pdf'
};

const server = createServer(async (req, res) => {
  const fail = (status, msg) => {
    res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', Connection: 'close' });
    res.end(msg);
  };
  if (req.headers.host !== `${HOST}:${PORT}`) return fail(403, 'Usa ' + origin);
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, origin).pathname);
  } catch {
    return fail(400, 'Indirizzo non valido.');
  }
  if (pathname === '/api' || pathname.startsWith('/api/')) {
    return fail(503, 'Modalita locale: cloud e Gemini disattivati.');
  }
  if (!['GET', 'HEAD'].includes(req.method)) return fail(405, 'Metodo non disponibile.');
  if (pathname.includes('\\') || pathname.includes('\0')) return fail(400, 'Percorso non valido.');
  const path = resolve(publicDir, '.' + (pathname === '/' ? '/index.html' : pathname));
  if (!path.startsWith(publicDir + sep)) return fail(404, 'File non trovato.');
  let fileInfo;
  try {
    fileInfo = await stat(path);
    if (!fileInfo.isFile()) return fail(404, 'File non trovato.');
  } catch {
    return fail(404, 'File non trovato.');
  }
  res.writeHead(200, {
    'Content-Type': types[extname(path)] ?? 'application/octet-stream',
    'Content-Length': fileInfo.size,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-cache',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
  });
  if (req.method === 'HEAD') return res.end();
  const stream = createReadStream(path);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`La porta ${PORT} e' gia' in uso. Se VR Legio e' gia' aperta, usa ${origin}.`);
  } else console.error('Avvio non riuscito:', err.message);
  process.exitCode = 1;
});

server.listen(PORT, HOST, () => {
  console.log('VR Legio Offline - ' + origin);
  console.log('Lascia aperta questa finestra. Per chiudere: Ctrl+C.');
  if (process.platform === 'win32' && !process.argv.includes('--no-browser')) {
    const opener = spawn('cmd.exe', ['/d', '/c', `start "" ${origin}`], {
      detached: true, stdio: 'ignore', windowsHide: true
    });
    opener.on('error', () => console.log('Apri a mano nel browser: ' + origin));
    opener.unref();
  }
});
