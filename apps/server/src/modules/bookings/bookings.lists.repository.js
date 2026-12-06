/**
 * Booking lists (My Bookings tabs, dealer requests and bookings) and the expiry
 * job's lookups. Order clauses come from LIST_ORDERS only.
 */
import { BOOKING_STATUSES } from '@autolink/shared';

import { query } from '../../db/pool.js';

/** Columns every booking list row needs; expects b, v, d, u, p, img. */
const LIST_SELECT = `
  b.id, b.reference, b.status, b.start_date, b.end_date, b.days, b.with_driver, b.total,
  b.payment_method, b.created_at, b.updated_at,
  v.id AS vehicle_id, v.make, v.model, v.variant, v.year,
  img.key_400, img.key_800,
  d.id AS dealership_id, d.business_name,
  u.full_name, u.phone AS customer_phone,
  p.status AS payment_status,
  count(*) OVER () AS total_count`;

const LIST_FROM = `
  FROM bookings b
  JOIN vehicles v ON v.id = b.vehicle_id
  JOIN dealerships d ON d.id = b.dealership_id
  JOIN users u ON u.id = b.customer_id
  JOIN payments p ON p.booking_id = b.id
  LEFT JOIN vehicle_images img ON img.vehicle_id = v.id AND img.position = 0`;

/** @param {Record<string, any>} r */
const toListItem = (r) => ({
  id: r.id,
  reference: r.reference,
  status: r.status,
  startDate: r.start_date,
  endDate: r.end_date,
  days: r.days,
  withDriver: r.with_driver,
  total: r.total,
  paymentMethod: r.payment_method,
  paymentStatus: r.payment_status,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  vehicle: {
    id: r.vehicle_id,
    make: r.make,
    model: r.model,
    variant: r.variant,
    year: r.year,
    coverKeys: r.key_400 ? { 400: r.key_400, 800: r.key_800 } : null,
  },
  dealership: { id: r.dealership_id, businessName: r.business_name },
  customer: { fullName: r.full_name, phone: r.customer_phone },
});

/** Orders for list pages; callers pick a key, never raw SQL. */
export const LIST_ORDERS = Object.freeze({
  startAsc: 'b.start_date ASC, b.created_at ASC, b.id',
  startDesc: 'b.start_date DESC, b.created_at DESC, b.id',
  endDesc: 'b.end_date DESC, b.id',
  updatedDesc: 'b.updated_at DESC, b.id',
  createdAsc: 'b.created_at ASC, b.id',
});

/**
 * One page of bookings matching every given condition.
 * @param {{ customerId?: string, dealerUserId?: string, statuses?: readonly string[],
 *   vehicleId?: string, from?: string, to?: string }} where
 * @param {{ order: keyof typeof LIST_ORDERS, page?: number, pageSize?: number }} options
 *   no page = every row
 * @returns {Promise<{ items: ReturnType<typeof toListItem>[], total: number }>}
 */
export async function listBookings(where, { order, page, pageSize }, client) {
  const params = [
    where.customerId ?? null,
    where.dealerUserId ?? null,
    where.statuses ?? null,
    where.vehicleId ?? null,
    where.from ?? null,
    where.to ?? null,
  ];
  // No page: every row (LIMIT NULL is no limit).
  const limits = page ? [pageSize, (page - 1) * pageSize] : [null, 0];
  const conditions = `
    ($1::uuid IS NULL OR b.customer_id = $1)
    AND ($2::uuid IS NULL OR d.user_id = $2)
    AND ($3::booking_status[] IS NULL OR b.status = ANY($3))
    AND ($4::uuid IS NULL OR b.vehicle_id = $4)
    AND ($5::date IS NULL OR b.end_date >= $5)
    AND ($6::date IS NULL OR b.start_date <= $6)`;
  const { rows } = await query(
    `SELECT ${LIST_SELECT} ${LIST_FROM} WHERE ${conditions}
     ORDER BY ${LIST_ORDERS[order]} LIMIT $7 OFFSET $8`,
    [...params, ...limits],
    client,
  );
  let total = rows[0] ? Number(rows[0].total_count) : 0;
  if (!rows[0] && page > 1) {
    const counted = await query(
      `SELECT count(*)::integer AS n ${LIST_FROM} WHERE ${conditions}`,
      params,
      client,
    );
    total = counted.rows[0].n;
  }
  return { items: rows.map(toListItem), total };
}

/**
 * Pending requests made before `before` (for the expiry job), oldest first.
 * @param {Date} before
 * @param {Date} [after] only requests made after this (expiry warnings)
 * @returns {Promise<string[]>}
 */
export async function findPendingIdsCreatedBetween(before, after = null, client) {
  const { rows } = await query(
    `SELECT id FROM bookings
     WHERE status = $3 AND created_at <= $1 AND ($2::timestamptz IS NULL OR created_at > $2)
     ORDER BY created_at, id`,
    [before, after, BOOKING_STATUSES.PENDING],
    client,
  );
  return rows.map((r) => r.id);
}
