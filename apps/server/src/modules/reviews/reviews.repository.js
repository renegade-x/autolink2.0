/**
 * Reviews (PRD 5.12): SQL only. Reviewer names are reduced to "First L." by the
 * service, so full names never leave the server for public lists.
 */
import { query } from '../../db/pool.js';

/** Columns every review row needs; expects r, u (customer), v. */
const REVIEW_SELECT = `
  r.id, r.booking_id, r.rating, r.cleanliness, r.condition, r.communication, r.value,
  r.comment, r.dealer_reply, r.replied_at, r.created_at,
  u.full_name,
  v.id AS vehicle_id, v.make, v.model, v.variant, v.year,
  count(*) OVER () AS total_count`;

const REVIEW_FROM = `
  FROM reviews r
  JOIN users u ON u.id = r.customer_id
  JOIN vehicles v ON v.id = r.vehicle_id`;

/** @param {Record<string, any>} r */
const toReview = (r) => ({
  id: r.id,
  bookingId: r.booking_id,
  rating: r.rating,
  cleanliness: r.cleanliness,
  condition: r.condition,
  communication: r.communication,
  value: r.value,
  comment: r.comment,
  dealerReply: r.dealer_reply,
  repliedAt: r.replied_at,
  createdAt: r.created_at,
  customerFullName: r.full_name,
  vehicle: { id: r.vehicle_id, make: r.make, model: r.model, variant: r.variant, year: r.year },
});

/**
 * The booking a review is written for, locked so two submissions queue up.
 * `completedAt` is when the dealer marked it returned (the status event).
 * @param {string} bookingId
 * @param {import('pg').ClientBase} client
 */
export async function lockBookingForReview(bookingId, client) {
  const { rows } = await query(
    `SELECT b.id, b.status, b.customer_id, b.vehicle_id, b.dealership_id,
       (SELECT max(e.created_at) FROM booking_events e
         WHERE e.booking_id = b.id AND e.to_status = 'completed') AS completed_at
     FROM bookings b WHERE b.id = $1
     FOR UPDATE OF b`,
    [bookingId],
    client,
  );
  const r = rows[0];
  if (!r) return null;
  return {
    id: r.id,
    status: r.status,
    customerId: r.customer_id,
    vehicleId: r.vehicle_id,
    dealershipId: r.dealership_id,
    completedAt: r.completed_at,
  };
}

/**
 * @param {{ bookingId: string, vehicleId: string, dealershipId: string, customerId: string,
 *   rating: number, cleanliness: number, condition: number, communication: number,
 *   value: number, comment?: string | null }} review
 * @param {import('pg').ClientBase} client
 * @returns {Promise<string>} the new id
 */
export async function insertReview(review, client) {
  const { rows } = await query(
    `INSERT INTO reviews (booking_id, vehicle_id, dealership_id, customer_id,
       rating, cleanliness, condition, communication, value, comment)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING id`,
    [
      review.bookingId,
      review.vehicleId,
      review.dealershipId,
      review.customerId,
      review.rating,
      review.cleanliness,
      review.condition,
      review.communication,
      review.value,
      review.comment ?? null,
    ],
    client,
  );
  return rows[0].id;
}

/**
 * One review with the dealership owner, locked for a reply.
 * @param {string} reviewId
 * @param {import('pg').ClientBase} client
 */
export async function lockReviewForReply(reviewId, client) {
  const { rows } = await query(
    `SELECT r.id, r.booking_id, r.dealer_reply, d.user_id AS dealer_user_id
     FROM reviews r JOIN dealerships d ON d.id = r.dealership_id
     WHERE r.id = $1
     FOR UPDATE OF r`,
    [reviewId],
    client,
  );
  const r = rows[0];
  return r
    ? {
        id: r.id,
        bookingId: r.booking_id,
        dealerReply: r.dealer_reply,
        dealerUserId: r.dealer_user_id,
      }
    : null;
}

/**
 * Sets or edits the dealer's reply; `replied_at` is the latest edit.
 * @param {string} reviewId
 * @param {string} reply
 * @param {import('pg').ClientBase} client
 */
export async function updateReply(reviewId, reply, client) {
  await query(
    'UPDATE reviews SET dealer_reply = $2, replied_at = now() WHERE id = $1',
    [reviewId, reply],
    client,
  );
}

/**
 * One review by id (any reader; the service decides what to show).
 * @param {string} reviewId
 * @param {import('pg').ClientBase} [client]
 */
export async function findReview(reviewId, client) {
  const { rows } = await query(
    `SELECT ${REVIEW_SELECT} ${REVIEW_FROM} WHERE r.id = $1`,
    [reviewId],
    client,
  );
  return rows[0] ? toReview(rows[0]) : null;
}

/**
 * The review of a booking, or null.
 * @param {string} bookingId
 * @param {import('pg').ClientBase} [client]
 */
export async function findReviewByBooking(bookingId, client) {
  const { rows } = await query(
    `SELECT ${REVIEW_SELECT} ${REVIEW_FROM} WHERE r.booking_id = $1`,
    [bookingId],
    client,
  );
  return rows[0] ? toReview(rows[0]) : null;
}

/**
 * One page of reviews, newest first. Filters are fixed columns; values are parameters.
 * @param {{ vehicleId?: string, dealershipId?: string, dealerUserId?: string, rating?: number }} filters
 * @param {{ page: number, pageSize: number }} paging
 */
export async function listReviews(filters, { page, pageSize }) {
  const where = [];
  const params = [];
  const add = (sql, value) => {
    params.push(value);
    where.push(sql.replace('?', `$${params.length}`));
  };
  if (filters.vehicleId) add('r.vehicle_id = ?', filters.vehicleId);
  if (filters.dealershipId) add('r.dealership_id = ?', filters.dealershipId);
  if (filters.dealerUserId) {
    add('r.dealership_id = (SELECT id FROM dealerships WHERE user_id = ?)', filters.dealerUserId);
  }
  if (filters.rating) add('r.rating = ?', filters.rating);
  params.push(pageSize, (page - 1) * pageSize);
  const { rows } = await query(
    `SELECT ${REVIEW_SELECT} ${REVIEW_FROM}
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY r.created_at DESC, r.id
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return { total: rows[0] ? Number(rows[0].total_count) : 0, items: rows.map(toReview) };
}

/**
 * A dealership's averages: overall, each aspect, and how many reviews gave each
 * star count (for the summary bars). Null without reviews.
 * @param {{ dealershipId?: string, dealerUserId?: string }} owner one of the two
 */
export async function findDealershipSummary({ dealershipId, dealerUserId }) {
  const { rows } = await query(
    `SELECT count(*)::integer AS review_count,
       round(avg(rating), 2) AS avg_rating,
       round(avg(cleanliness), 2) AS cleanliness, round(avg(condition), 2) AS condition,
       round(avg(communication), 2) AS communication, round(avg(value), 2) AS value,
       count(*) FILTER (WHERE rating = 5)::integer AS stars_5,
       count(*) FILTER (WHERE rating = 4)::integer AS stars_4,
       count(*) FILTER (WHERE rating = 3)::integer AS stars_3,
       count(*) FILTER (WHERE rating = 2)::integer AS stars_2,
       count(*) FILTER (WHERE rating = 1)::integer AS stars_1
     FROM reviews
     WHERE dealership_id = coalesce($1, (SELECT id FROM dealerships WHERE user_id = $2))`,
    [dealershipId ?? null, dealerUserId ?? null],
  );
  const r = rows[0];
  if (!r || r.review_count === 0) return null;
  return {
    reviewCount: r.review_count,
    avgRating: Number(r.avg_rating),
    breakdown: {
      cleanliness: Number(r.cleanliness),
      condition: Number(r.condition),
      communication: Number(r.communication),
      value: Number(r.value),
    },
    stars: { 5: r.stars_5, 4: r.stars_4, 3: r.stars_3, 2: r.stars_2, 1: r.stars_1 },
  };
}
