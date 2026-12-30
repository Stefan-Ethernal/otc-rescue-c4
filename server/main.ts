import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { collectBody } from './common/request.js';
import { config } from './config.js';
import { serveWeb } from './web.js';

const app = await NestFactory.create<NestExpressApplication>(AppModule, {
  // The body is collected as bytes and read only after the session and the role were checked.
  bodyParser: false,
  logger: ['error', 'warn', 'log'],
});
app.set('query parser', 'simple');
app.disable('x-powered-by');
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        // These two would make browsers insist on HTTPS, which is for the proxy in front to decide.
        upgradeInsecureRequests: null,
        styleSrc: ["'self'"],
        fontSrc: ["'self'"],
      },
    },
    strictTransportSecurity: false,
  }),
);
app.use('/api', (_: Request, response: Response, next: NextFunction) => {
  response.set('Cache-Control', 'no-store');
  next();
});
app.use('/api', collectBody());
serveWeb(app);
app.setGlobalPrefix('api');
app.enableShutdownHooks();

await app.listen(config.port);
new Logger('Server').log(`Listening on http://localhost:${config.port}`);
if (config.testClock) {
  new Logger('Server').warn(
    'TEST_CLOCK=1: every request can set its own time. Never use this in production.',
  );
}
