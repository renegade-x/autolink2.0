/**
 * Migration and reset helpers shared by the db:* scripts and the test setup.
 */
import path from 'node:path';

import { runner } from 'node-pg-migrate';
import { Client } from 'pg';

import { isLocalDatabase } from './ssl.js';

export const MIGRATIONS_DIR = path.resolve(import.meta.dirname, '../../../../db/migrations');
export const MIGRATIONS_TABLE = 'pgmigrations';

/**
 * Runs migrations up (all pending) or down (one by default).
 * @param {{ databaseUrl: string, ssl?: false | import('node:tls').ConnectionOptions, direction?: 'up' | 'down', count?: number, log?: (msg: string) => void }} options
 * @returns {Promise<{ name: string }[]>} migrations that ran
 */
export function runMigrations({
  databaseUrl,
  ssl = false,
  direction = 'up',
  count,
  log = () => {},
}) {
  return runner({
    databaseUrl: { connectionString: databaseUrl, ssl },
    dir: MIGRATIONS_DIR,
    migrationsTable: MIGRATIONS_TABLE,
    direction,
    count: count ?? (direction === 'up' ? Infinity : 1),
    checkOrder: true,
    singleTransaction: true,
    log,
  });
}

/**
 * Throws unless a destructive operation on this database is allowed:
 * never in production, never on a non-local host.
 * @param {string | undefined} databaseUrl
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {string} database name
 */
export function assertSafeToReset(databaseUrl, env = process.env) {
  if (!databaseUrl) throw new Error('DATABASE_URL is not set. Copy .env.example to .env.');
  if (env.NODE_ENV === 'production') {
    throw new Error('Refusing to reset or seed: NODE_ENV is production.');
  }
  const { hostname, pathname } = new URL(databaseUrl);
  // Destructive operations may touch this machine only.
  if (!isLocalDatabase(databaseUrl)) {
    throw new Error(`Refusing to reset or seed a non-local database (host "${hostname}").`);
  }
  return decodeURIComponent(pathname.slice(1));
}

/**
 * Empties every table except the migration history, in one statement.
 * @param {import('pg').ClientBase} client
 */
export async function truncateAllTables(client) {
  const { rows } = await client.query(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> $1`,
    [MIGRATIONS_TABLE],
  );
  if (rows.length === 0) return;
  // Names come from the catalogue, not user input; quoted to be safe with any name.
  const tables = rows.map((r) => `"${r.tablename.replaceAll('"', '""')}"`).join(', ');
  await client.query(`TRUNCATE ${tables} RESTART IDENTITY CASCADE`);
}

/**
 * Drops everything in the public schema (tables, views, types, extensions,
 * migration history) and recreates it empty. Caller must check assertSafeToReset first.
 * @param {string} databaseUrl
 */
export async function dropAllObjects(databaseUrl) {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    // One transaction, so an interrupted reset never leaves the database without a schema;
    // IF EXISTS repairs one that an older, interrupted run left that way (bug B23).
    await client.query('BEGIN');
    await client.query('DROP SCHEMA IF EXISTS public CASCADE');
    await client.query('CREATE SCHEMA public');
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}
