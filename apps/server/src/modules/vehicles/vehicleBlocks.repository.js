/**
 * Blackouts (availability_blocks): dealer-set dates when a car cannot be booked.
 */
import { BLOCKING_BOOKING_STATUSES } from '@autolink/shared';

import { query } from '../../db/pool.js';

/**
 * @typedef {{ id: string, vehicleId: string, startDate: string, endDate: string,
 *   reason: string | null, createdAt: Date }} Blackout
 */

const COLUMNS = `id, vehicle_id, start_date::text AS start_date, end_date::text AS end_date,
  reason, created_at`;

/** @returns {Blackout} */
const toBlackout = (r) => ({
  id: r.id,
  vehicleId: r.vehicle_id,
  startDate: r.start_date,
  endDate: r.end_date,
  reason: r.reason,
  createdAt: r.created_at,
});

/**
 * Blackouts that end on or after `fromDate`, earliest first.
 * @param {string} vehicleId
 * @param {string} fromDate
 */
export async function listBlocks(vehicleId, fromDate, client) {
  const { rows } = await query(
    `SELECT ${COLUMNS} FROM availability_blocks
     WHERE vehicle_id = $1 AND end_date >= $2::date
     ORDER BY start_date, id`,
    [vehicleId, fromDate],
    client,
  );
  return rows.map(toBlackout);
}

/**
 * Whether a holding booking (pending, confirmed, active) shares a day with the range.
 * @param {string} vehicleId
 * @param {string} from
 * @param {string} to
 */
export async function hasHoldingBooking(vehicleId, from, to, client) {
  const { rows } = await query(
    `SELECT EXISTS (
       SELECT 1 FROM bookings
       WHERE vehicle_id = $1 AND status = ANY($4::booking_status[])
         AND daterange(start_date, end_date, '[]') && daterange($2::date, $3::date, '[]')
     ) AS clash`,
    [vehicleId, from, to, BLOCKING_BOOKING_STATUSES],
    client,
  );
  return rows[0].clash;
}

/**
 * @param {string} vehicleId
 * @param {{ startDate: string, endDate: string, reason?: string | null }} block
 * @returns {Promise<Blackout>}
 */
export async function insertBlock(vehicleId, { startDate, endDate, reason }, client) {
  const { rows } = await query(
    `INSERT INTO availability_blocks (vehicle_id, start_date, end_date, reason)
     VALUES ($1, $2, $3, $4)
     RETURNING ${COLUMNS}`,
    [vehicleId, startDate, endDate, reason ?? null],
    client,
  );
  return toBlackout(rows[0]);
}

/**
 * Deletes one of the car's blackouts. @returns {Promise<boolean>} false when none matched
 * @param {string} vehicleId
 * @param {string} blockId
 */
export async function deleteBlock(vehicleId, blockId, client) {
  const { rowCount } = await query(
    'DELETE FROM availability_blocks WHERE id = $1 AND vehicle_id = $2',
    [blockId, vehicleId],
    client,
  );
  return rowCount > 0;
}
