import { fileURLToPath } from 'node:url';
import type { NestExpressApplication } from '@nestjs/platform-express';
import express, { type NextFunction, type Request, type Response } from 'express';

const WEB_DIR = fileURLToPath(new URL('../web', import.meta.url));

/** Serves the built user interface. Its routes live in the browser, so every path outside `/api` gets the same page. */
export function serveWeb(app: NestExpressApplication): void {
  // Vite puts a hash of the content into these names, so they never change.
  app.use(
    '/assets',
    express.static(`${WEB_DIR}/assets`, { immutable: true, maxAge: '1y', index: false }),
  );
  app.use(express.static(WEB_DIR, { index: false }));
  app.use((request: Request, response: Response, next: NextFunction) => {
    const { path, method } = request;
    const isPage = !/^\/(api|assets)(\/|$)/i.test(path) && (method === 'GET' || method === 'HEAD');
    if (!isPage) return next();
    response.set('Cache-Control', 'no-cache').sendFile('index.html', { root: WEB_DIR });
  });
}
