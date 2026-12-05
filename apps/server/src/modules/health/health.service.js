import { serviceUnavailable } from '../../lib/AppError.js';
import { logger } from '../../lib/logger.js';
import { pingDatabase } from './health.repository.js';

/** Liveness: the process is up and serving requests. Never touches dependencies. */
export function getHealth() {
  return { status: 'ok' };
}

/**
 * Readiness: the API can do real work, i.e. PostgreSQL answers.
 * @throws {import('../../lib/AppError.js').AppError} 503 NOT_READY when the database is unreachable
 */
export async function checkReadiness() {
  try {
    await pingDatabase();
  } catch (error) {
    logger.warn({ err: error }, 'Readiness check failed: database unreachable');
    throw serviceUnavailable('The service is not ready. Please try again shortly.', 'NOT_READY');
  }
  return { status: 'ok', database: 'ok' };
}
