/**
 * Admin read models: every user and every listing, searchable and paged.
 * Reads across the users, dealerships, vehicles and bookings tables.
 */
import { BOOKING_STATUSES } from '@autolink/shared';

import { query } from '../../db/pool.js';

/** ILIKE pattern that matches the text anywhere, with %, _ and \ taken literally. */
const containsPattern = (text) => `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** Optional filters as SQL conditions with numbered parameters. */
function whereClause(filters) {
  const conditions = [];
  const params = [];
  for (const [sql, value] of filters) {
    if (value === undefined) continue;
    params.push(value);
    conditions.push(sql.replaceAll('$?', `$${params.length}`));
  }
  return { where: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '', params };
}

const pageParams = (params, { page, pageSize }) => [...params, pageSize, (page - 1) * pageSize];
const limitOffset = (params) => `LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;

/** @param {Record<string, any>} r */
const toAdminUser = (r) => ({
  id: r.id,
  fullName: r.full_name,
  email: r.email,
  phone: r.phone,
  role: r.role,
  status: r.status,
  createdAt: r.created_at,
  dealership: r.dealership_id ? { id: r.dealership_id, businessName: r.business_name } : null,
});

/**
 * GET /admin/users: newest accounts first.
 * @param {{ q?: string, role?: string, status?: string, page: number, pageSize: number }} options
 */
export async function listUsers({ q, role, status, ...paging }, client) {
  const { where, params } = whereClause([
    ['(u.full_name ILIKE $? OR u.email::text ILIKE $?)', q && containsPattern(q)],
    ['u.role = $?', role],
    ['u.status = $?', status],
  ]);
  const { rows } = await query(
    `SELECT u.id, u.full_name, u.email, u.phone, u.role, u.status, u.created_at,
       d.id AS dealership_id, d.business_name, count(*) OVER () AS total_count
     FROM users u
     LEFT JOIN dealerships d ON d.user_id = u.id
     ${where}
     ORDER BY u.created_at DESC, u.id
     ${limitOffset(params)}`,
    pageParams(params, paging),
    client,
  );
  return { items: rows.map(toAdminUser), total: rows[0]?.total_count ?? 0 };
}

/** @param {Record<string, any>} r */
const toAdminVehicle = (r) => ({
  id: r.id,
  make: r.make,
  model: r.model,
  variant: r.variant,
  year: r.year,
  city: r.city,
  status: r.status,
  pricePerDay: r.price_per_day,
  openBookings: r.open_bookings,
  createdAt: r.created_at,
  dealership: { id: r.dealership_id, businessName: r.business_name },
});

/**
 * GET /admin/vehicles: every listing, newest first, with how many pending or
 * confirmed bookings a removal would cancel.
 * @param {{ q?: string, status?: string, page: number, pageSize: number }} options
 */
export async function listVehicles({ q, status, ...paging }, client) {
  const { where, params } = whereClause([
    [
      `(concat_ws(' ', v.year, v.make, v.model, v.variant) ILIKE $? OR d.business_name ILIKE $?)`,
      q && containsPattern(q),
    ],
    ['v.status = $?', status],
  ]);
  const open = [BOOKING_STATUSES.PENDING, BOOKING_STATUSES.CONFIRMED];
  const { rows } = await query(
    `SELECT v.id, v.make, v.model, v.variant, v.year, v.city, v.status, v.price_per_day,
       v.created_at, d.id AS dealership_id, d.business_name,
       (SELECT count(*) FROM bookings b
        WHERE b.vehicle_id = v.id AND b.status = ANY($${params.length + 3}::booking_status[])
       ) AS open_bookings,
       count(*) OVER () AS total_count
     FROM vehicles v
     JOIN dealerships d ON d.id = v.dealership_id
     ${where}
     ORDER BY v.created_at DESC, v.id
     ${limitOffset(params)}`,
    [...pageParams(params, paging), open],
    client,
  );
  return { items: rows.map(toAdminVehicle), total: rows[0]?.total_count ?? 0 };
}
