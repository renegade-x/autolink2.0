/**
 * Every 5 minutes: expire unanswered requests and warn about ones close to expiry
 * (ARCHITECTURE 5). A PostgreSQL advisory lock lets only one app instance run it
 * at a time; the per-booking status re-check makes a repeat run harmless anyway.
 */
import { schedule } from 'node-cron';

import { getPool } from '../db/pool.js';
import { logger } from '../lib/logger.js';
import { expireOverdueRequests, warnExpiringRequests } from '../modules/bookings/index.js';

export const EXPIRY_LOCK_KEY = 424242;
export const EXPIRY_INTERVAL_MS = 5 * 60 * 1000;
const EVERY_FIVE_MINUTES = '*/5 * * * *';

/**
 * One run. Returns null when another instance holds the lock.
 * @param {{ pool?: import('pg').Pool }} [options]
 * @returns {Promise<{ expired: number, warned: number } | null>}
 */
export async function runExpiryJob({ pool = getPool() } = {}) {
  const client = await pool.connect();
  try {
    const { rows } = await client.query('SELECT pg_try_advisory_lock($1) AS locked', [
      EXPIRY_LOCK_KEY,
    ]);
    if (!rows[0].locked) return null;
    try {
      const expired = await expireOverdueRequests();
      const warned = await warnExpiringRequests(EXPIRY_INTERVAL_MS);
      if (expired || warned) logger.info({ expired, warned }, 'Request expiry job');
      return { expired, warned };
    } finally {
      await client.query('SELECT pg_advisory_unlock($1)', [EXPIRY_LOCK_KEY]);
    }
  } finally {
    client.release();
  }
}

/**
 * Starts the schedule (the API process calls this; tests call runExpiryJob directly).
 * @returns {{ stop: () => void | Promise<void> }}
 */
export function startExpiryJob() {
  return schedule(
    EVERY_FIVE_MINUTES,
    async () => {
      try {
        await runExpiryJob();
      } catch (error) {
        logger.error({ err: error }, 'Request expiry job failed');
      }
    },
    { noOverlap: true, name: 'expire-requests' },
  );
}
