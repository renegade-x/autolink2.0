import express from 'express';

/**
 * Builds the Express app without listening, so tests can mount it directly.
 * Middleware, modules and error handling are added in Phase 3.
 * @returns {import('express').Express}
 */
export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  return app;
}
