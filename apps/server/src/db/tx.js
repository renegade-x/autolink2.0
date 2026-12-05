/**
 * Transactions. Every multi-step write runs inside withTransaction (CLAUDE.md 7).
 */
import { logger } from '../lib/logger.js';
import { getPool } from './pool.js';

/** Callbacks to run after COMMIT, per transaction client. */
const afterCommitQueues = new WeakMap();

/**
 * Runs fn in a transaction on one pooled client. Commits when fn resolves,
 * rolls back and rethrows when it rejects, then runs after-commit callbacks.
 * @template T
 * @param {(client: import('pg').PoolClient) => Promise<T>} fn
 * @param {{ pool?: import('pg').Pool }} [options]
 * @returns {Promise<T>}
 */
export async function withTransaction(fn, { pool = getPool() } = {}) {
  const client = await pool.connect();
  const queue = [];
  afterCommitQueues.set(client, queue);
  let result;
  try {
    await client.query('BEGIN');
    result = await fn(client);
    await client.query('COMMIT');
  } catch (error) {
    await rollbackQuietly(client, error);
    throw error;
  } finally {
    afterCommitQueues.delete(client);
    client.release();
  }
  await runAfterCommit(queue);
  return result;
}

/**
 * Schedules work for after the transaction on this client commits. Dropped on rollback.
 * @param {import('pg').ClientBase} client a client from withTransaction
 * @param {() => unknown | Promise<unknown>} fn
 */
export function afterCommit(client, fn) {
  const queue = afterCommitQueues.get(client);
  if (!queue) {
    throw new Error('afterCommit() needs the client of an open withTransaction().');
  }
  queue.push(fn);
}

async function rollbackQuietly(client, cause) {
  try {
    await client.query('ROLLBACK');
  } catch (rollbackError) {
    // The original error matters more; a failed rollback means the connection is gone.
    logger.error({ err: rollbackError, cause }, 'ROLLBACK failed');
  }
}

/** After-commit work must never undo or fail a committed request: log and continue. */
async function runAfterCommit(queue) {
  for (const fn of queue) {
    try {
      await fn();
    } catch (error) {
      logger.error({ err: error }, 'After-commit callback failed');
    }
  }
}
