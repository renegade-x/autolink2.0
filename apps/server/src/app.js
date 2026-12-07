import { existsSync } from 'node:fs';
import path from 'node:path';

import compression from 'compression';
import cookieParser from 'cookie-parser';
import express from 'express';

import { getEnv, REPO_ROOT } from './config/env.js';
import { attachUser } from './middleware/auth.js';
import { errorHandler } from './middleware/errorHandler.js';
import { httpLogger } from './middleware/httpLogger.js';
import { notFound } from './middleware/notFound.js';
import { requestId } from './middleware/requestId.js';
import { heicFrameHeaders, securityHeaders } from './middleware/security.js';
import { adminRouter } from './modules/admin/index.js';
import { authRouter } from './modules/auth/index.js';
import { bookingsRouter } from './modules/bookings/index.js';
import { dealerRouter } from './modules/dealer/index.js';
import { dealershipsRouter } from './modules/dealerships/index.js';
import { favouritesRouter } from './modules/favourites/index.js';
import { healthRouter } from './modules/health/index.js';
import { notificationsRouter, registerNotifications } from './modules/notifications/index.js';
import { reviewsRouter } from './modules/reviews/index.js';
import { usersRouter } from './modules/users/index.js';
import { vehiclesRouter } from './modules/vehicles/index.js';

export const CLIENT_DIST = path.join(REPO_ROOT, 'apps/client/dist');
const JSON_LIMIT = '100kb';
const ONE_YEAR = '365d';

/** All API routes, mounted under /api. Feature modules are added here phase by phase. */
function createApiRouter() {
  const api = express.Router();
  api.use(healthRouter);
  // Health probes stay outside attachUser: they must answer without a session lookup.
  api.use(attachUser);
  api.use(authRouter);
  api.use(usersRouter);
  api.use(dealershipsRouter);
  api.use(dealerRouter);
  api.use(vehiclesRouter);
  api.use(bookingsRouter);
  api.use(favouritesRouter);
  api.use(notificationsRouter);
  api.use(reviewsRouter);
  api.use(adminRouter);
  api.use(notFound);
  return api;
}

/**
 * Production only: the built client. Hashed assets are cached forever; any other
 * GET that accepts HTML gets index.html so client-side routes work on reload.
 * @param {import('express').Express} app
 * @param {string} distDir
 */
function serveClient(app, distDir) {
  app.use('/heic', heicFrameHeaders);
  app.use(
    express.static(distDir, {
      index: false,
      setHeaders: (res, filePath) => {
        const hashed = filePath.includes(`${path.sep}assets${path.sep}`);
        res.set('Cache-Control', hashed ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    }),
  );
  // An old page asking for a chunk from an earlier build gets a 404, not HTML.
  app.use('/assets', notFound);
  // The home page has its own copy of index.html that preloads the hero photo (vite/homeHeroPreload.js).
  const homePage = existsSync(path.join(distDir, 'home.html')) ? 'home.html' : 'index.html';
  app.get('/{*path}', (req, res, next) => {
    if (!req.accepts('html')) return next();
    const page = req.path === '/' ? homePage : 'index.html';
    res.set('Cache-Control', 'no-cache').sendFile(path.join(distDir, page));
  });
}

/**
 * Builds the Express app without listening, so tests can mount it directly.
 * Pipeline order follows ARCHITECTURE 6.1.
 * @param {{ env?: ReturnType<typeof getEnv>, clientDist?: string }} [options]
 * @returns {import('express').Express}
 */
export function createApp({ env = getEnv(), clientDist = CLIENT_DIST } = {}) {
  // Domain-event listeners live on the process-wide bus; registering is idempotent.
  registerNotifications();
  const app = express();
  app.disable('x-powered-by');
  // How many proxies' X-Forwarded-For to believe, so rate limits key on the real client IP.
  // Too many lets clients spoof their IP; too few makes every user share the proxy's (S2).
  app.set('trust proxy', env.trustProxy);

  app.use(requestId);
  app.use(httpLogger);
  app.use(securityHeaders);
  app.use(compression());
  app.use(express.json({ limit: JSON_LIMIT }));
  app.use(cookieParser());

  app.use('/api', createApiRouter());
  // Upload keys are unique per processed file and never reused, so they can be cached forever.
  // A missing file is a 404; it must never fall through to the client page.
  app.use(
    '/uploads',
    express.static(env.UPLOAD_DIR, { index: false, immutable: true, maxAge: ONE_YEAR }),
    notFound,
  );

  if (env.isProduction && existsSync(clientDist)) serveClient(app, clientDist);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
