/**
 * SQL for the public catalogue: search, one live car, its booked days and similar
 * cars (ARCHITECTURE 9.3). Every filter is a parameter; the sort order comes from
 * the SORT_ORDERS whitelist; the status lists come from shared constants.
 */
import {
  BLOCKING_BOOKING_STATUSES,
  BOOKING_RULES,
  DRIVER_OPTIONS,
  RENTAL_KINDS,
  VEHICLE_STATUSES,
} from '@autolink/shared';

import { query } from '../../db/pool.js';
import { toVehicle } from './vehicles.repository.js';

// Constants, not input: written into the SQL so the planner can use the partial
// gist index of the bookings exclusion constraint.
const BLOCKING = BLOCKING_BOOKING_STATUSES.map((status) => `'${status}'`).join(', ');
const ACTIVE = `'${VEHICLE_STATUSES.ACTIVE}'`;

/**
 * Live cars with the great-deal comparison price: the average daily price of live
 * cars in the same city and category (PRD 5.5). `city` (a parameter or NULL) narrows
 * the set before the window; the average is per city anyway, so it is unchanged.
 * Used where many cars are listed (search, similar cars).
 * @param {string} city SQL parameter, e.g. '$1'
 */
const liveCarsInCity = (city) => `
  live AS (
    SELECT v.*, avg(v.price_per_day) OVER (PARTITION BY v.city, v.category) AS peer_avg_price
    FROM vehicles v
    WHERE v.status = ${ACTIVE} AND (${city}::text IS NULL OR v.city = ${city}::text)
  )`;

/**
 * The same rows for a few chosen cars: the comparison price is computed per car
 * (an index lookup) instead of a window over every live car (load test, Phase 16).
 * @param {string} filter SQL condition on `v`
 */
const liveCarsWhere = (filter) => `
  live AS (
    SELECT v.*, (
      SELECT avg(p.price_per_day) FROM vehicles p
      WHERE p.status = ${ACTIVE} AND p.city = v.city AND p.category = v.category
    ) AS peer_avg_price
    FROM vehicles v
    WHERE v.status = ${ACTIVE} AND ${filter}
  )`;

/** Card columns; expects `c` (a live row), `d`, `img`, `rs`, `tc` and `$great` bound. */
const cardColumns = (great) => `
  c.*,
  (c.price_per_day * 100 <= c.peer_avg_price * (100 - ${great})) AS great_deal,
  d.business_name, d.logo_url AS dealer_logo_url, d.area AS dealer_area, d.city AS dealer_city,
  img.key_400, img.key_800, img.key_1600, img.width AS cover_width, img.height AS cover_height,
  rs.avg_rating, coalesce(rs.review_count, 0) AS review_count,
  coalesce(tc.trip_count, 0) AS trip_count`;

const CARD_JOINS = `
  JOIN dealerships d ON d.id = c.dealership_id
  LEFT JOIN vehicle_images img ON img.vehicle_id = c.id AND img.position = 0
  LEFT JOIN vehicle_rating_stats rs ON rs.vehicle_id = c.id
  LEFT JOIN vehicle_trip_counts tc ON tc.vehicle_id = c.id`;

/**
 * True when the car has no holding booking or blackout touching [from, to].
 * Inclusive ranges, so a return on the pickup day counts as an overlap.
 */
const isFree = (car, from, to) => `(
  NOT EXISTS (
    SELECT 1 FROM bookings b
    WHERE b.vehicle_id = ${car}.id AND b.status IN (${BLOCKING})
      AND daterange(b.start_date, b.end_date, '[]') && daterange(${from}, ${to}, '[]'))
  AND NOT EXISTS (
    SELECT 1 FROM availability_blocks k
    WHERE k.vehicle_id = ${car}.id
      AND daterange(k.start_date, k.end_date, '[]') && daterange(${from}, ${to}, '[]')))`;

/** Sort whitelist (PRD 5.5). Every order ends on id so pages never repeat a car. */
const SORT_ORDERS = Object.freeze({
  recommended:
    'coalesce(c.avg_rating, 0) * ln(c.review_count + 1) DESC, c.trip_count DESC, c.created_at DESC',
  price_asc: 'c.sort_price ASC',
  price_desc: 'c.sort_price DESC',
  newest: 'c.created_at DESC',
  rating: 'c.avg_rating DESC NULLS LAST, c.review_count DESC',
});

/**
 * @typedef {object} SearchFilters
 * @property {string} [city]
 * @property {string} [from]
 * @property {string} [to]
 * @property {'self' | 'driver'} [driver]
 * @property {string[]} category
 * @property {string[]} transmission
 * @property {string[]} fuel
 * @property {number} [seatsMin]
 * @property {number} [priceMin]
 * @property {number} [priceMax]
 * @property {string[]} features slugs; the car needs every one
 * @property {boolean} [instantBook]
 * @property {keyof typeof SORT_ORDERS} sort
 * @property {number} page
 * @property {number} pageSize
 */

/**
 * One page of live cars matching the filters. With dates, only cars free for the
 * whole range, and `trip_total` (same formula as shared quote()) orders by price.
 * @param {SearchFilters} filters
 */
export async function searchVehicles(filters, client) {
  const orderBy = SORT_ORDERS[filters.sort];
  if (!orderBy) throw new Error(`Unknown sort: ${filters.sort}`);
  const params = [
    filters.city ?? null, // $1
    filters.from ?? null, // $2
    filters.to ?? null, // $3
    filters.driver ?? null, // $4
    filters.category ?? [], // $5
    filters.transmission ?? [], // $6
    filters.fuel ?? [], // $7
    filters.seatsMin ?? null, // $8
    filters.priceMin ?? null, // $9
    filters.priceMax ?? null, // $10
    filters.features ?? [], // $11
    filters.instantBook ?? null, // $12
    BOOKING_RULES.GREAT_DEAL_BELOW_AVG_PCT, // $13
    BOOKING_RULES.WEEKLY_DISCOUNT_MIN_DAYS, // $14
    BOOKING_RULES.MONTHLY_DISCOUNT_MIN_DAYS, // $15
    filters.pageSize, // $16
    (filters.page - 1) * filters.pageSize, // $17
  ];
  const { rows } = await query(
    `WITH ${liveCarsInCity('$1')},
     matches AS (
       SELECT ${cardColumns('$13')}, t.trip_total,
         coalesce(t.trip_total, c.price_per_day) AS sort_price
       FROM live c
       ${CARD_JOINS}
       LEFT JOIN LATERAL (
         SELECT p.subtotal - round(p.subtotal * p.pct / 100.0)::integer
           + CASE WHEN p.with_driver THEN coalesce(c.driver_fee_per_day, 0) * p.days ELSE 0 END
           AS trip_total
         FROM (
           SELECT n.days, c.price_per_day * n.days AS subtotal,
             CASE WHEN n.days >= $15 THEN c.monthly_discount_pct
                  WHEN n.days >= $14 THEN c.weekly_discount_pct ELSE 0 END AS pct,
             ($4::text = '${RENTAL_KINDS.WITH_DRIVER}'
               OR c.driver_option = '${DRIVER_OPTIONS.DRIVER}') AS with_driver
           FROM (SELECT ($3::date - $2::date + 1) AS days) n
         ) p
         WHERE $2::date IS NOT NULL
       ) t ON true
       WHERE ($1::text IS NULL OR c.city = $1)
         AND ($4::text IS NULL
           OR ($4 = '${RENTAL_KINDS.SELF_DRIVE}' AND c.driver_option <> '${DRIVER_OPTIONS.DRIVER}')
           OR ($4 = '${RENTAL_KINDS.WITH_DRIVER}' AND c.driver_option <> '${DRIVER_OPTIONS.SELF}'))
         AND (cardinality($5::vehicle_category[]) = 0 OR c.category = ANY($5::vehicle_category[]))
         AND (cardinality($6::transmission[]) = 0 OR c.transmission = ANY($6::transmission[]))
         AND (cardinality($7::fuel_type[]) = 0 OR c.fuel = ANY($7::fuel_type[]))
         AND ($8::integer IS NULL OR c.seats >= $8)
         AND ($9::integer IS NULL OR c.price_per_day >= $9)
         AND ($10::integer IS NULL OR c.price_per_day <= $10)
         AND (cardinality($11::text[]) = 0 OR (
           SELECT count(*) FROM vehicle_features vf JOIN features f ON f.id = vf.feature_id
           WHERE vf.vehicle_id = c.id AND f.slug = ANY($11::text[])) = cardinality($11::text[]))
         AND ($12::boolean IS NULL OR c.instant_book = $12)
         AND ($2::date IS NULL OR ${isFree('c', '$2::date', '$3::date')})
     )
     SELECT c.*, count(*) OVER () AS total_count FROM matches c
     ORDER BY ${orderBy}, c.id
     LIMIT $16 OFFSET $17`,
    params,
    client,
  );
  let total = rows[0] ? Number(rows[0].total_count) : 0;
  if (!rows[0] && filters.page > 1) {
    // Past the last page: read the total from the first page instead.
    total = (await searchVehicles({ ...filters, page: 1, pageSize: 1 }, client)).total;
  }
  return { total, items: rows.map(toCard) };
}

/**
 * Up to `limit` other live cars in the same city: same category first, then the
 * closest daily price.
 * @param {{ id: string, city: string, category: string, pricePerDay: number }} vehicle
 * @param {number} limit
 */
export async function findSimilarVehicles(vehicle, limit, client) {
  const { rows } = await query(
    `WITH ${liveCarsInCity('$2')}
     SELECT ${cardColumns('$5')}
     FROM live c
     ${CARD_JOINS}
     WHERE c.city = $2 AND c.id <> $1
     ORDER BY (c.category = $3::vehicle_category) DESC, abs(c.price_per_day - $4), c.id
     LIMIT $6`,
    [
      vehicle.id,
      vehicle.city,
      vehicle.category,
      vehicle.pricePerDay,
      BOOKING_RULES.GREAT_DEAL_BELOW_AVG_PCT,
      limit,
    ],
    client,
  );
  return rows.map(toCard);
}

/**
 * One live car as a card plus its full listing fields, or null.
 * @param {string} id
 */
export async function findLiveVehicle(id, client) {
  const { rows } = await query(
    `WITH ${liveCarsWhere('v.id = $1')}
     SELECT ${cardColumns('$2')}
     FROM live c
     ${CARD_JOINS}`,
    [id, BOOKING_RULES.GREAT_DEAL_BELOW_AVG_PCT],
    client,
  );
  return rows[0] ? toCard(rows[0]) : null;
}

/**
 * Live cars among the given ids as cards (any order; missing or hidden cars left out).
 * @param {string[]} ids
 */
export async function findLiveVehiclesByIds(ids, client) {
  if (ids.length === 0) return [];
  const { rows } = await query(
    `WITH ${liveCarsWhere('v.id = ANY($1::uuid[])')}
     SELECT ${cardColumns('$2')}
     FROM live c
     ${CARD_JOINS}`,
    [ids, BOOKING_RULES.GREAT_DEAL_BELOW_AVG_PCT],
    client,
  );
  return rows.map(toCard);
}

/**
 * A dealership's live cars, newest first (public dealership page).
 * @param {string} dealershipId
 */
export async function findLiveVehiclesByDealership(dealershipId, client) {
  const { rows } = await query(
    `WITH ${liveCarsWhere('v.dealership_id = $1')}
     SELECT ${cardColumns('$2')}
     FROM live c
     ${CARD_JOINS}
     ORDER BY c.created_at DESC, c.id`,
    [dealershipId, BOOKING_RULES.GREAT_DEAL_BELOW_AVG_PCT],
    client,
  );
  return rows.map(toCard);
}

/**
 * The car's rating per aspect (vehicle_rating_stats), or null without reviews.
 * @param {string} vehicleId
 */
export async function findRatingBreakdown(vehicleId, client) {
  const { rows } = await query(
    `SELECT avg_cleanliness, avg_condition, avg_communication, avg_value
     FROM vehicle_rating_stats WHERE vehicle_id = $1`,
    [vehicleId],
    client,
  );
  const r = rows[0];
  if (!r) return null;
  return {
    cleanliness: Number(r.avg_cleanliness),
    condition: Number(r.avg_condition),
    communication: Number(r.avg_communication),
    value: Number(r.avg_value),
  };
}

/** Feature catalogue entries of one car, in catalogue order. @param {string} vehicleId */
export async function findVehicleFeatures(vehicleId, client) {
  const { rows } = await query(
    `SELECT f.id, f."group", f.name, f.slug
     FROM vehicle_features vf JOIN features f ON f.id = vf.feature_id
     WHERE vf.vehicle_id = $1
     ORDER BY f."group", f.name`,
    [vehicleId],
    client,
  );
  return rows;
}

/**
 * Days the car cannot be booked within [from, to]: holding bookings and blackouts,
 * clipped to the window, earliest first. No booking details leave this function.
 * @param {string} vehicleId
 * @param {string} from
 * @param {string} to
 * @returns {Promise<{ from: string, to: string }[]>}
 */
export async function findUnavailableRanges(vehicleId, from, to, client) {
  const { rows } = await query(
    `SELECT greatest(start_date, $2::date)::text AS from_date,
       least(end_date, $3::date)::text AS to_date
     FROM (
       SELECT start_date, end_date FROM bookings
       WHERE vehicle_id = $1 AND status IN (${BLOCKING})
       UNION ALL
       SELECT start_date, end_date FROM availability_blocks WHERE vehicle_id = $1
     ) held
     WHERE daterange(start_date, end_date, '[]') && daterange($2::date, $3::date, '[]')
     ORDER BY 1, 2`,
    [vehicleId, from, to],
    client,
  );
  return rows.map((r) => ({ from: r.from_date, to: r.to_date }));
}

/**
 * Whether the car is free for every day of [from, to].
 * @param {string} vehicleId
 * @param {string} from
 * @param {string} to
 */
export async function isVehicleFree(vehicleId, from, to, client) {
  const { rows } = await query(
    `SELECT ${isFree('v', '$2::date', '$3::date')} AS free FROM vehicles v WHERE v.id = $1`,
    [vehicleId, from, to],
    client,
  );
  return rows[0]?.free === true;
}

/**
 * @typedef {import('./vehicles.repository.js').Vehicle & {
 *   greatDeal: boolean, avgRating: number | null, reviewCount: number, tripCount: number,
 *   coverKeys: { 400: string, 800: string, 1600: string } | null,
 *   coverSize: { width: number, height: number } | null,
 *   dealership: { id: string, businessName: string, logoUrl: string | null,
 *     area: string, city: string } }} VehicleCard
 */

/** @returns {VehicleCard} */
function toCard(row) {
  return {
    ...toVehicle(row),
    greatDeal: row.great_deal === true,
    avgRating: row.avg_rating === null ? null : Number(row.avg_rating),
    reviewCount: row.review_count,
    tripCount: row.trip_count,
    coverKeys: row.key_400 ? { 400: row.key_400, 800: row.key_800, 1600: row.key_1600 } : null,
    coverSize: row.key_400 ? { width: row.cover_width, height: row.cover_height } : null,
    dealership: {
      id: row.dealership_id,
      businessName: row.business_name,
      logoUrl: row.dealer_logo_url,
      area: row.dealer_area,
      city: row.dealer_city,
    },
  };
}
