/**
 * SQL for vehicles, their features and rules, and the feature catalogue.
 * Returns camelCase objects. Column names come from the constant maps below,
 * never from input.
 */
import { query } from '../../db/pool.js';

/** API field → column, for every listing field a dealer can write. */
export const FIELD_COLUMNS = Object.freeze({
  make: 'make',
  model: 'model',
  variant: 'variant',
  year: 'year',
  category: 'category',
  transmission: 'transmission',
  fuel: 'fuel',
  seats: 'seats',
  bags: 'bags',
  description: 'description',
  city: 'city',
  pickupArea: 'pickup_area',
  pricePerDay: 'price_per_day',
  driverOption: 'driver_option',
  driverFeePerDay: 'driver_fee_per_day',
  weeklyDiscountPct: 'weekly_discount_pct',
  monthlyDiscountPct: 'monthly_discount_pct',
  depositAmount: 'deposit_amount',
  kmPerDay: 'km_per_day',
  extraKmFee: 'extra_km_fee',
  instantBook: 'instant_book',
});

const FIELD_KEYS = Object.keys(FIELD_COLUMNS);

/**
 * @typedef {object} Vehicle
 * @property {string} id
 * @property {string} dealershipId
 * @property {string} status
 * @property {Date} createdAt
 * @property {Date} updatedAt
 * (plus every key of FIELD_COLUMNS)
 */

/** @returns {Vehicle} */
export const toVehicle = (row) => ({
  id: row.id,
  dealershipId: row.dealership_id,
  ...Object.fromEntries(FIELD_KEYS.map((key) => [key, row[FIELD_COLUMNS[key]]])),
  status: row.status,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/** Only the keys this map knows, so callers can pass a validated body as-is. */
const writableEntries = (fields) =>
  FIELD_KEYS.filter((key) => fields[key] !== undefined).map((key) => [
    FIELD_COLUMNS[key],
    fields[key],
  ]);

/**
 * @param {string} dealershipId
 * @param {Record<string, any>} fields any listing fields (validated)
 * @param {string} [status] defaults to draft
 * @returns {Promise<Vehicle>}
 */
export async function insertVehicle(dealershipId, fields, status = 'draft', client) {
  const entries = writableEntries(fields);
  const columns = ['dealership_id', 'status', ...entries.map(([column]) => column)];
  const values = [dealershipId, status, ...entries.map(([, value]) => value)];
  const placeholders = values.map((_, i) => `$${i + 1}`).join(', ');
  const { rows } = await query(
    `INSERT INTO vehicles (${columns.join(', ')}) VALUES (${placeholders}) RETURNING *`,
    values,
    client,
  );
  return toVehicle(rows[0]);
}

/**
 * @param {string} id
 * @param {{ lock?: boolean }} [options] lock = FOR UPDATE (inside a transaction)
 * @returns {Promise<Vehicle | null>}
 */
export async function findVehicle(id, { lock = false } = {}, client) {
  const { rows } = await query(
    `SELECT * FROM vehicles WHERE id = $1${lock ? ' FOR UPDATE' : ''}`,
    [id],
    client,
  );
  return rows[0] ? toVehicle(rows[0]) : null;
}

/**
 * @param {string} id
 * @param {Record<string, any>} fields
 * @returns {Promise<Vehicle>}
 */
export async function updateVehicle(id, fields, client) {
  const entries = writableEntries(fields);
  if (entries.length === 0) return findVehicle(id, {}, client);
  const sets = entries.map(([column], i) => `${column} = $${i + 2}`).join(', ');
  const { rows } = await query(
    `UPDATE vehicles SET ${sets} WHERE id = $1 RETURNING *`,
    [id, ...entries.map(([, value]) => value)],
    client,
  );
  return toVehicle(rows[0]);
}

/** @param {string} id @param {string} status */
export async function setStatus(id, status, client) {
  const { rows } = await query(
    `UPDATE vehicles SET status = $2 WHERE id = $1 RETURNING *`,
    [id, status],
    client,
  );
  return toVehicle(rows[0]);
}

/** Grouped catalogue order: group, then name. */
export async function listFeatures(client) {
  const { rows } = await query(
    `SELECT id, "group", name, slug FROM features ORDER BY "group", name`,
    [],
    client,
  );
  return rows;
}

/**
 * @param {string[]} ids
 * @returns {Promise<string[]>} the ids that exist
 */
export async function findExistingFeatureIds(ids, client) {
  if (ids.length === 0) return [];
  const { rows } = await query(`SELECT id FROM features WHERE id = ANY($1::uuid[])`, [ids], client);
  return rows.map((r) => r.id);
}

/** @param {string} vehicleId @returns {Promise<string[]>} */
export async function findVehicleFeatureIds(vehicleId, client) {
  const { rows } = await query(
    `SELECT feature_id FROM vehicle_features WHERE vehicle_id = $1 ORDER BY feature_id`,
    [vehicleId],
    client,
  );
  return rows.map((r) => r.feature_id);
}

/** Replaces the car's features (call inside a transaction). */
export async function replaceVehicleFeatures(vehicleId, featureIds, client) {
  await query(`DELETE FROM vehicle_features WHERE vehicle_id = $1`, [vehicleId], client);
  if (featureIds.length === 0) return;
  await query(
    `INSERT INTO vehicle_features (vehicle_id, feature_id)
     SELECT $1, unnest($2::uuid[])`,
    [vehicleId, featureIds],
    client,
  );
}

/**
 * @param {string} vehicleId
 * @returns {Promise<{ ruleKey: string, customText: string | null, fineAmount: number | null }[]>}
 */
export async function findVehicleRules(vehicleId, client) {
  const { rows } = await query(
    `SELECT rule_key, custom_text, fine_amount FROM vehicle_rules
     WHERE vehicle_id = $1 ORDER BY created_at, id`,
    [vehicleId],
    client,
  );
  return rows.map((r) => ({
    ruleKey: r.rule_key,
    customText: r.custom_text,
    fineAmount: r.fine_amount,
  }));
}

/** Replaces the car's rules, keeping their order (call inside a transaction). */
export async function replaceVehicleRules(vehicleId, rules, client) {
  await query(`DELETE FROM vehicle_rules WHERE vehicle_id = $1`, [vehicleId], client);
  if (rules.length === 0) return;
  await query(
    `INSERT INTO vehicle_rules (vehicle_id, rule_key, custom_text, fine_amount, created_at)
     SELECT $1, r.rule_key, r.custom_text, r.fine_amount,
       clock_timestamp() + make_interval(secs => r.ord / 1000.0)
     FROM unnest($2::text[], $3::text[], $4::int[]) WITH ORDINALITY
       AS r(rule_key, custom_text, fine_amount, ord)`,
    [
      vehicleId,
      rules.map((r) => r.ruleKey),
      rules.map((r) => r.customText ?? null),
      rules.map((r) => r.fineAmount ?? null),
    ],
    client,
  );
}

/**
 * Photo count and the cover's small image key.
 * @param {string} vehicleId
 * @returns {Promise<{ photoCount: number, coverKey: string | null }>}
 */
export async function findPhotoSummary(vehicleId, client) {
  const { rows } = await query(
    `SELECT count(*)::integer AS photo_count,
       (SELECT key_400 FROM vehicle_images WHERE vehicle_id = $1 AND is_cover) AS cover_key
     FROM vehicle_images WHERE vehicle_id = $1`,
    [vehicleId],
    client,
  );
  return { photoCount: rows[0].photo_count, coverKey: rows[0].cover_key };
}

/**
 * Bookings that still hold dates on the car.
 * @param {string} vehicleId
 * @param {readonly string[]} statuses
 */
export async function countBookingsInStatuses(vehicleId, statuses, client) {
  const { rows } = await query(
    `SELECT count(*)::integer AS n FROM bookings WHERE vehicle_id = $1 AND status = ANY($2::booking_status[])`,
    [vehicleId, statuses],
    client,
  );
  return rows[0].n;
}

/**
 * One page of a dealership's fleet, newest change first, with photo and review stats.
 * @param {string} dealershipId
 * @param {{ status?: string, page: number, pageSize: number }} options
 */
export async function listFleet(dealershipId, { status, page, pageSize }, client) {
  const params = [dealershipId, status ?? null, pageSize, (page - 1) * pageSize];
  const { rows } = await query(
    `SELECT v.*, count(*) OVER () AS total_count,
       (SELECT count(*)::integer FROM vehicle_images i WHERE i.vehicle_id = v.id) AS photo_count,
       (SELECT key_400 FROM vehicle_images i WHERE i.vehicle_id = v.id AND i.is_cover) AS cover_key,
       r.avg_rating, coalesce(r.review_count, 0) AS review_count,
       coalesce(t.trip_count, 0) AS trip_count
     FROM vehicles v
     LEFT JOIN vehicle_rating_stats r ON r.vehicle_id = v.id
     LEFT JOIN vehicle_trip_counts t ON t.vehicle_id = v.id
     WHERE v.dealership_id = $1 AND ($2::vehicle_status IS NULL OR v.status = $2)
     ORDER BY v.updated_at DESC, v.id
     LIMIT $3 OFFSET $4`,
    params,
    client,
  );
  return {
    total: rows[0] ? Number(rows[0].total_count) : await countFleet(dealershipId, status, client),
    items: rows.map((row) => ({
      ...toVehicle(row),
      photoCount: row.photo_count,
      coverKey: row.cover_key,
      avgRating: row.avg_rating === null ? null : Number(row.avg_rating),
      reviewCount: row.review_count,
      tripCount: row.trip_count,
    })),
  };
}

/** Total when the requested page is past the end (no rows to read the window count from). */
async function countFleet(dealershipId, status, client) {
  const { rows } = await query(
    `SELECT count(*)::integer AS n FROM vehicles
     WHERE dealership_id = $1 AND ($2::vehicle_status IS NULL OR status = $2)`,
    [dealershipId, status ?? null],
    client,
  );
  return rows[0].n;
}
