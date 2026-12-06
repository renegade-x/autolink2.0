/**
 * SQL for car photos. Positions run 0..n-1 with no gaps and the photo at
 * position 0 is the cover; every write here keeps that true.
 */
import { query } from '../../db/pool.js';

/**
 * @typedef {{ id: string, position: number, isCover: boolean, width: number, height: number,
 *   keys: { 400: string, 800: string, 1600: string } }} VehicleImage
 */

/** @returns {VehicleImage} */
const toImage = (row) => ({
  id: row.id,
  position: row.position,
  isCover: row.is_cover,
  width: row.width,
  height: row.height,
  keys: { 400: row.key_400, 800: row.key_800, 1600: row.key_1600 },
});

/**
 * @param {string} vehicleId
 * @returns {Promise<VehicleImage[]>} in display order
 */
export async function listImages(vehicleId, client) {
  const { rows } = await query(
    `SELECT id, position, is_cover, width, height, key_400, key_800, key_1600
     FROM vehicle_images WHERE vehicle_id = $1 ORDER BY position`,
    [vehicleId],
    client,
  );
  return rows.map(toImage);
}

/**
 * @param {{ id: string, vehicleId: string, position: number, width: number, height: number,
 *   keys: { 400: string, 800: string, 1600: string } }} image
 */
export async function insertImage(image, client) {
  await query(
    `INSERT INTO vehicle_images
       (id, vehicle_id, position, is_cover, key_400, key_800, key_1600, width, height)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      image.id,
      image.vehicleId,
      image.position,
      image.position === 0,
      image.keys[400],
      image.keys[800],
      image.keys[1600],
      image.width,
      image.height,
    ],
    client,
  );
}

/**
 * Puts the photos in the given order: positions 0..n-1, the first one the cover.
 * Two statements because the one-cover index is checked row by row, while the
 * (vehicle, position) constraint is checked at the end of the statement.
 * @param {string} vehicleId
 * @param {string[]} imageIds every photo of the car, in the new order
 */
export async function applyOrder(vehicleId, imageIds, client) {
  await query(
    'UPDATE vehicle_images SET is_cover = false WHERE vehicle_id = $1 AND is_cover',
    [vehicleId],
    client,
  );
  await query(
    `UPDATE vehicle_images AS v
     SET position = o.ord - 1, is_cover = (o.ord = 1)
     FROM unnest($2::uuid[]) WITH ORDINALITY AS o(id, ord)
     WHERE v.id = o.id AND v.vehicle_id = $1`,
    [vehicleId, imageIds],
    client,
  );
}

/**
 * @param {string} vehicleId
 * @param {string} imageId
 * @returns {Promise<VehicleImage | null>} the deleted photo
 */
export async function deleteImage(vehicleId, imageId, client) {
  const { rows } = await query(
    `DELETE FROM vehicle_images WHERE id = $1 AND vehicle_id = $2
     RETURNING id, position, is_cover, width, height, key_400, key_800, key_1600`,
    [imageId, vehicleId],
    client,
  );
  return rows[0] ? toImage(rows[0]) : null;
}

/**
 * Points a photo at new files (same id, position and cover).
 * @param {string} vehicleId
 * @param {string} imageId
 * @param {{ keys: { 400: string, 800: string, 1600: string }, width: number, height: number }} files
 * @returns {Promise<VehicleImage | null>} the photo as it was, or null if it does not exist
 */
export async function replaceImageFiles(vehicleId, imageId, files, client) {
  const { rows } = await query(
    `WITH old AS (
       SELECT * FROM vehicle_images WHERE id = $1 AND vehicle_id = $2 FOR UPDATE
     )
     UPDATE vehicle_images AS v
     SET key_400 = $3, key_800 = $4, key_1600 = $5, width = $6, height = $7
     FROM old WHERE v.id = old.id
     RETURNING old.id, old.position, old.is_cover, old.width, old.height,
       old.key_400, old.key_800, old.key_1600`,
    [
      imageId,
      vehicleId,
      files.keys[400],
      files.keys[800],
      files.keys[1600],
      files.width,
      files.height,
    ],
    client,
  );
  return rows[0] ? toImage(rows[0]) : null;
}
