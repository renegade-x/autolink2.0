/**
 * Notifications SQL: the inbox, unread counts, read marks, and the booking
 * details a notification's text needs.
 */
import { query } from '../../db/pool.js';

/** @param {Record<string, any>} r */
const toNotification = (r) => ({
  id: r.id,
  type: r.type,
  title: r.title,
  body: r.body,
  link: r.link,
  readAt: r.read_at,
  createdAt: r.created_at,
});

/**
 * @param {{ userId: string, type: string, title: string, body: string, link: string }} row
 * @param {import('pg').ClientBase} client the emitting transaction
 */
export async function insertNotification({ userId, type, title, body, link }, client) {
  await query(
    `INSERT INTO notifications (user_id, type, title, body, link) VALUES ($1, $2, $3, $4, $5)`,
    [userId, type, title, body, link],
    client,
  );
}

/**
 * Who is involved in a booking and what to call it, read inside the event's transaction.
 * @param {string} bookingId
 * @param {import('pg').ClientBase} client
 */
export async function findBookingContext(bookingId, client) {
  const { rows } = await query(
    `SELECT b.id, b.customer_id, b.start_date, b.end_date,
       d.user_id AS dealer_user_id, d.business_name,
       v.make, v.model, v.variant, v.year,
       u.full_name
     FROM bookings b
     JOIN dealerships d ON d.id = b.dealership_id
     JOIN vehicles v ON v.id = b.vehicle_id
     JOIN users u ON u.id = b.customer_id
     WHERE b.id = $1`,
    [bookingId],
    client,
  );
  const r = rows[0];
  if (!r) return null;
  return {
    bookingId: r.id,
    customerId: r.customer_id,
    dealerUserId: r.dealer_user_id,
    dealer: r.business_name,
    customerName: r.full_name,
    startDate: r.start_date,
    endDate: r.end_date,
    vehicle: { make: r.make, model: r.model, variant: r.variant, year: r.year },
  };
}

/**
 * Names and cars for review notifications.
 * @param {string} reviewId
 * @param {import('pg').ClientBase} client
 */
export async function findReviewContext(reviewId, client) {
  const { rows } = await query(
    `SELECT r.booking_id, r.rating, r.customer_id, u.full_name, d.user_id AS dealer_user_id,
       d.business_name, v.make, v.model, v.variant, v.year
     FROM reviews r
     JOIN users u ON u.id = r.customer_id
     JOIN dealerships d ON d.id = r.dealership_id
     JOIN vehicles v ON v.id = r.vehicle_id
     WHERE r.id = $1`,
    [reviewId],
    client,
  );
  const r = rows[0];
  if (!r) return null;
  return {
    bookingId: r.booking_id,
    rating: r.rating,
    customerId: r.customer_id,
    customerName: r.full_name,
    dealerUserId: r.dealer_user_id,
    dealer: r.business_name,
    vehicle: { make: r.make, model: r.model, variant: r.variant, year: r.year },
  };
}

/**
 * One page of a user's notifications, newest first, with the total and unread count.
 * @param {string} userId
 * @param {{ page: number, pageSize: number }} paging
 */
export async function listNotifications(userId, { page, pageSize }) {
  const [list, counts] = await Promise.all([
    query(
      `SELECT id, type, title, body, link, read_at, created_at
       FROM notifications WHERE user_id = $1
       ORDER BY created_at DESC, id DESC
       LIMIT $2 OFFSET $3`,
      [userId, pageSize, (page - 1) * pageSize],
    ),
    query(
      `SELECT count(*)::int AS total, count(*) FILTER (WHERE read_at IS NULL)::int AS unread
       FROM notifications WHERE user_id = $1`,
      [userId],
    ),
  ]);
  return { items: list.rows.map(toNotification), ...counts.rows[0] };
}

/** @param {string} userId */
export async function countUnread(userId) {
  const { rows } = await query(
    'SELECT count(*)::int AS count FROM notifications WHERE user_id = $1 AND read_at IS NULL',
    [userId],
  );
  return rows[0].count;
}

/**
 * Marks one of the user's notifications read (keeps the first read time).
 * @param {string} id
 * @param {string} userId
 * @returns {Promise<ReturnType<typeof toNotification> | null>} null when it is not theirs
 */
export async function markRead(id, userId) {
  const { rows } = await query(
    `UPDATE notifications SET read_at = coalesce(read_at, now())
     WHERE id = $1 AND user_id = $2
     RETURNING id, type, title, body, link, read_at, created_at`,
    [id, userId],
  );
  return rows[0] ? toNotification(rows[0]) : null;
}

/**
 * @param {string} userId
 * @returns {Promise<number>} how many were unread
 */
export async function markAllRead(userId) {
  const { rowCount } = await query(
    'UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL',
    [userId],
  );
  return rowCount;
}

/**
 * The car's owner and name, for the listing-removed notice.
 * @param {string} vehicleId
 * @param {import('pg').ClientBase} client
 */
export async function findVehicleContext(vehicleId, client) {
  const { rows } = await query(
    `SELECT d.user_id AS dealer_user_id, v.make, v.model, v.variant, v.year
     FROM vehicles v JOIN dealerships d ON d.id = v.dealership_id
     WHERE v.id = $1`,
    [vehicleId],
    client,
  );
  const r = rows[0];
  if (!r) return null;
  return {
    dealerUserId: r.dealer_user_id,
    vehicle: { make: r.make, model: r.model, variant: r.variant, year: r.year },
  };
}
