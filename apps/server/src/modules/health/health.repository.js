import { query } from '../../db/pool.js';

/**
 * Round trip to PostgreSQL.
 * @param {import('pg').ClientBase | import('pg').Pool} [client]
 */
export async function pingDatabase(client) {
  await query('SELECT 1', [], client);
}
