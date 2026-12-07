/**
 * The shared PostgreSQL pool. Created on first use so importing modules never
 * opens connections (tests and scripts stay in control).
 */
import { Pool, types } from 'pg';

import { getEnv } from '../config/env.js';
import { logger } from '../lib/logger.js';
import { pgSslOption } from './ssl.js';

// Business dates are 'YYYY-MM-DD' strings in Asia/Karachi; turning them into
// JS Dates at machine-local midnight would shift them across zones.
types.setTypeParser(types.builtins.DATE, (value) => value);
// COUNT(*) and SUM() return int8; our counts and rupee totals fit safely in a double.
types.setTypeParser(types.builtins.INT8, (value) => Number(value));

const CONNECT_TIMEOUT_MS = 5_000;
const IDLE_TIMEOUT_MS = 30_000;

/** @type {Pool | undefined} */
let pool;

/** @returns {Pool} */
export function getPool() {
  if (!pool) {
    const env = getEnv();
    pool = new Pool({
      connectionString: env.DATABASE_URL,
      max: env.DB_POOL_MAX,
      connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
      idleTimeoutMillis: IDLE_TIMEOUT_MS,
      application_name: 'autolink-api',
      ssl: pgSslOption(env.databaseSsl, env.DATABASE_CA_FILE),
    });
    // An idle client can lose its connection (e.g. PostgreSQL restarts); the
    // pool discards it, so log and carry on instead of crashing the process.
    pool.on('error', (error) => logger.error({ err: error }, 'Idle PostgreSQL client error'));
  }
  return pool;
}

/**
 * Runs one parameterised query on the given client, or on the pool.
 * @param {string} text SQL with $1, $2 placeholders
 * @param {unknown[]} [params]
 * @param {import('pg').ClientBase | Pool} [client]
 */
export function query(text, params = [], client = getPool()) {
  return client.query(text, params);
}

/** Closes the pool (graceful shutdown, end of tests). Safe to call twice. */
export async function closePool() {
  if (!pool) return;
  const closing = pool;
  pool = undefined;
  await closing.end();
}
