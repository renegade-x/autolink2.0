/** Favourites SQL: the customer's saved car ids and idempotent save/remove. */
import { query } from '../../db/pool.js';

/**
 * The customer's saved car ids, most recently saved first.
 * @param {string} userId
 * @returns {Promise<string[]>}
 */
export async function listFavouriteIds(userId) {
  const { rows } = await query(
    'SELECT vehicle_id FROM favourites WHERE user_id = $1 ORDER BY created_at DESC, vehicle_id',
    [userId],
  );
  return rows.map((r) => r.vehicle_id);
}

/**
 * Saves a car; saving it again changes nothing (keeps the first save time).
 * @param {string} userId
 * @param {string} vehicleId
 */
export async function addFavourite(userId, vehicleId) {
  await query(
    `INSERT INTO favourites (user_id, vehicle_id) VALUES ($1, $2)
     ON CONFLICT (user_id, vehicle_id) DO NOTHING`,
    [userId, vehicleId],
  );
}

/**
 * Removes a saved car; removing one that is not saved changes nothing.
 * @param {string} userId
 * @param {string} vehicleId
 */
export async function removeFavourite(userId, vehicleId) {
  await query('DELETE FROM favourites WHERE user_id = $1 AND vehicle_id = $2', [userId, vehicleId]);
}
