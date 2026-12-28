/** A small web server for dist/. Location only works on https or localhost, so opening the file isn't enough. */
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = new URL('../dist/', import.meta.url);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

export function serve(port) {
  const listeners = new Set();

  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    if (pathname === '/_reload') {
      response.writeHead(200, { 'Content-Type': 'text/event-stream' });
      listeners.add(response);
      request.on('close', () => listeners.delete(response));
      return;
    }
    const file = pathname === '/' ? 'index.html' : normalize(pathname).slice(1);
    try {
      const body = await readFile(new URL(file, DIST));
      const type = TYPES[extname(file)] || 'application/octet-stream';
      response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
      response.end(body);
    } catch {
      response.writeHead(404).end('Not found');
    }
  });

  server.listen(port, () => console.log(`Open http://localhost:${port}`));
  return {
    /** Tell every open page to load again. */
    reload: () => listeners.forEach((listener) => listener.write('data: reload\n\n')),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) serve(Number(process.env.PORT) || 4173);
