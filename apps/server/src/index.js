/**
 * Process entry: validate env, start HTTP, shut down gracefully on SIGTERM/SIGINT.
 */
import process from 'node:process';

import { createApp } from './app.js';
import { EnvError, getEnv, startupWarnings } from './config/env.js';
import { closePool } from './db/pool.js';
import { startExpiryJob } from './jobs/expireRequests.js';
import { logger } from './lib/logger.js';
import { assertUploadDirWritable } from './lib/storage.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

function loadEnvOrExit() {
  try {
    return getEnv();
  } catch (error) {
    if (!(error instanceof EnvError)) throw error;
    logger.fatal(`${error.message}\nFix .env (see .env.example) and start again.`);
    process.exit(1);
  }
}

/**
 * Stop accepting connections, let in-flight requests finish, close the pool.
 * Gives up after 10 s so a stuck request cannot block a deploy (ARCHITECTURE 11).
 * @param {import('node:http').Server} server
 * @param {string} signal
 * @param {{ stop: () => void | Promise<void> }} jobs
 */
async function shutdown(server, signal, jobs) {
  logger.info({ signal }, 'Shutting down');
  const timer = setTimeout(() => {
    logger.error('Shutdown timed out; exiting');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  timer.unref();

  await jobs.stop();
  await new Promise((resolve) => {
    server.close(resolve);
    server.closeIdleConnections();
  });
  await closePool();
  logger.info('Shutdown complete');
  process.exit(0);
}

const env = loadEnvOrExit();
startupWarnings(env).forEach((warning) => logger.warn(warning));
try {
  await assertUploadDirWritable(env.UPLOAD_DIR);
} catch (error) {
  logger.fatal(`${error.message} Mount a persistent, writable volume there.`);
  process.exit(1);
}
const server = createApp({ env }).listen(env.PORT, (error) => {
  if (error) {
    logger.fatal({ err: error }, 'API failed to start');
    process.exit(1);
  }
  logger.info(`API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
});
const jobs = startExpiryJob();

let shuttingDown = false;
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => {
    if (shuttingDown) return;
    shuttingDown = true;
    shutdown(server, signal, jobs).catch((error) => {
      logger.error({ err: error }, 'Shutdown failed');
      process.exit(1);
    });
  });
}
