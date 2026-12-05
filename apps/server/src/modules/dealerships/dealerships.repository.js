import { query } from '../../db/pool.js';

/**
 * The empty dealership row a dealer gets at sign-up; onboarding fills it (Phase 6).
 * @param {string} userId
 * @param {import('pg').ClientBase} [client]
 * @returns {Promise<{ id: string, userId: string }>}
 */
export async function insertEmptyDealership(userId, client) {
  const { rows } = await query(
    `INSERT INTO dealerships (user_id) VALUES ($1) RETURNING id, user_id`,
    [userId],
    client,
  );
  return { id: rows[0].id, userId: rows[0].user_id };
}
