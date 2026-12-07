/**
 * Status-change SQL: lock a booking with its payment, update both.
 */
import { query } from '../../db/pool.js';

/**
 * @typedef {object} LockedBooking
 * @property {string} id
 * @property {string} status
 * @property {string} customerId
 * @property {string} dealerUserId
 * @property {string} startDate
 * @property {number} days
 * @property {number} kmPerDay
 * @property {number} extraKmFee
 * @property {number | null} startOdometer
 * @property {string} createdAt
 * @property {{ method: string, status: string }} payment
 */

/**
 * The booking row locked FOR UPDATE (status changes run one at a time per booking).
 * @param {string} id
 * @param {import('pg').ClientBase} client
 * @returns {Promise<LockedBooking | null>}
 */
export async function lockBooking(id, client) {
  const { rows } = await query(
    `SELECT b.id, b.status, b.customer_id, b.start_date, b.days, b.km_per_day,
       b.extra_km_fee, b.start_odometer, b.created_at, d.user_id AS dealer_user_id,
       p.method AS payment_method, p.status AS payment_status
     FROM bookings b
     JOIN dealerships d ON d.id = b.dealership_id
     JOIN payments p ON p.booking_id = b.id
     WHERE b.id = $1
     FOR UPDATE OF b, p`,
    [id],
    client,
  );
  const r = rows[0];
  if (!r) return null;
  return {
    id: r.id,
    status: r.status,
    customerId: r.customer_id,
    dealerUserId: r.dealer_user_id,
    startDate: r.start_date,
    days: r.days,
    kmPerDay: r.km_per_day,
    extraKmFee: r.extra_km_fee,
    startOdometer: r.start_odometer,
    createdAt: r.created_at,
    payment: { method: r.payment_method, status: r.payment_status },
  };
}

/** Booking columns a status change may set (camelCase → column). */
const STATUS_COLUMNS = Object.freeze({
  status: 'status',
  respondedAt: 'responded_at',
  declineReason: 'decline_reason',
  cancelReason: 'cancel_reason',
  cancelledBy: 'cancelled_by',
  startOdometer: 'start_odometer',
  endOdometer: 'end_odometer',
  extraKmCharge: 'extra_km_charge',
});

/**
 * @param {string} id
 * @param {Partial<Record<keyof typeof STATUS_COLUMNS, unknown>>} fields
 * @param {import('pg').ClientBase} client
 */
export async function updateBookingStatus(id, fields, client) {
  const entries = Object.entries(fields).filter(([key]) => key in STATUS_COLUMNS);
  const sets = entries.map(([key], i) => `${STATUS_COLUMNS[key]} = $${i + 2}`);
  await query(
    `UPDATE bookings SET ${sets.join(', ')} WHERE id = $1`,
    [id, ...entries.map(([, value]) => value)],
    client,
  );
}

/**
 * @param {string} bookingId
 * @param {string} status
 * @param {import('pg').ClientBase} client
 */
export async function updatePaymentStatus(bookingId, status, client) {
  await query(`UPDATE payments SET status = $2 WHERE booking_id = $1`, [bookingId, status], client);
}

/**
 * Ids of a car's bookings in the given statuses, oldest first.
 * @param {string} vehicleId
 * @param {string[]} statuses
 * @param {import('pg').ClientBase} client
 * @returns {Promise<string[]>}
 */
export async function findBookingIdsForVehicle(vehicleId, statuses, client) {
  const { rows } = await query(
    `SELECT id FROM bookings WHERE vehicle_id = $1 AND status = ANY($2::booking_status[])
     ORDER BY created_at, id`,
    [vehicleId, statuses],
    client,
  );
  return rows.map((r) => r.id);
}
