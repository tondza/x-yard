import react from '@vitejs/plugin-react';
import { createReadStream, existsSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const stylebookDir = fileURLToPath(
  new URL('../../design/moodboard/stylebook', import.meta.url),
);

const MIME: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

function serveStylebook(
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
): void {
  const pathname = decodeURIComponent((req.url ?? '/').split('?')[0] || '/');
  const prefix = '/stylebook';
  const relative =
    pathname === prefix || pathname.startsWith(`${prefix}/`)
      ? pathname.slice(prefix.length) || '/'
      : pathname;
  const file = relative.endsWith('/') ? `${relative}index.html` : relative;
  const filePath = resolve(stylebookDir, `.${file}`);
  if (filePath !== stylebookDir && !filePath.startsWith(`${stylebookDir}${sep}`)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }
  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  res.writeHead(200, {
    'Content-Type': MIME[extname(filePath).toLowerCase()] ??
      'application/octet-stream',
    'Cache-Control': 'no-cache',
  });
  createReadStream(filePath).pipe(res);
}

const stylebookDev = {
  name: 'x-yard-stylebook-dev',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/stylebook', serveStylebook);
  },
} satisfies Plugin;

/**
 * The client never talks to a hard-coded origin. `/api/*` is proxied to the
 * Fastify server so dev avoids CORS entirely and a reverse proxy can take over
 * in production with no client change. `/stylebook/*` serves the design
 * stylebook in dev only; the production build drops the prototype route, so
 * the stylebook stays outside the shipped bundle.
 */
export default defineConfig({
  plugins: [react(), stylebookDev],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
});