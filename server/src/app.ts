import { existsSync } from 'node:fs';
import path from 'node:path';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { IS_BUILD, REPO_ROOT, env, isAllowedOrigin } from './config/env';
import { attachSession, sameSiteOnly } from './middleware/auth';
import { apiNotFound, handleErrors } from './middleware/errors';
import { generalLimit } from './middleware/limits';
import { api } from './routes';
import { logger } from './utils/logger';

export function createApp(): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);
  app.set('query parser', 'simple');

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'blob:', 'https://tile.openstreetmap.org', 'https://*.cloudinary.com'],
          connectSrc: ["'self'", 'ws:', 'wss:'],
          fontSrc: ["'self'", 'data:'],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          upgradeInsecureRequests: env.https ? [] : null,
        },
      },
      strictTransportSecurity: env.https ? { maxAge: 31_536_000, includeSubDomains: false } : false,
      // OpenStreetMap refuses map tiles when the browser does not say which site is asking.
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use((_req, res, next) => {
    res.setHeader('Permissions-Policy', 'geolocation=(self), microphone=(self), camera=(self)');
    next();
  });
  app.use(cors({ origin: (origin, done) => done(null, !origin || isAllowedOrigin(origin)), credentials: true }));
  app.use(compression());
  if (!env.isTest) {
    app.use(
      pinoHttp({
        logger,
        autoLogging: { ignore: (req) => !req.url?.startsWith('/api') || req.url === '/api/health' },
        customLogLevel: (_req, res, error) => (error || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'debug'),
        serializers: { req: (req: { method: string; url: string }) => ({ method: req.method, url: req.url }), res: (res: { statusCode: number }) => ({ status: res.statusCode }) },
      }),
    );
  }

  app.use('/api', express.json({ limit: '200kb' }), cookieParser(), sameSiteOnly, attachSession, generalLimit);
  app.use('/api', api);
  app.use('/api', apiNotFound);

  // The finished build delivers both the API and the web app.
  const client = path.join(REPO_ROOT, 'client', 'dist');
  if (IS_BUILD && existsSync(path.join(client, 'index.html'))) {
    app.use('/assets', express.static(path.join(client, 'assets'), { immutable: true, maxAge: '1y' }));
    app.use(express.static(client, { index: false, maxAge: '1h' }));
    app.get('/{*path}', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(client, 'index.html'));
    });
  }
  app.use(handleErrors);
  return app;
}
