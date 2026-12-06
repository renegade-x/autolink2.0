/**
 * Dealer dashboard read models (PRD 5.11): counts, utilisation, earnings,
 * agenda, alerts and calendar bars. Read-only SQL across the dealer's own rows.
 */
import {
  BOOKING_STATUSES,
  CALENDAR_BOOKING_STATUSES,
  CALENDAR_VEHICLE_STATUSES,
  UTILISATION_VEHICLE_STATUSES,
  UTILISED_BOOKING_STATUSES,
  VEHICLE_STATUSES,
} from '@autolink/shared';

import { query } from '../../db/pool.js';

/** Days a range shares with [$from, $to] ('[]' ranges become '[)', so upper - lower = days). */
const sharedDaysSql = (start, end, from, to) =>
  `coalesce(upper(daterange(${start}, ${end}, '[]') * daterange(${from}, ${to}, '[]'))
     - lower(daterange(${start}, ${end}, '[]') * daterange(${from}, ${to}, '[]')), 0)`;

/** What a completed trip earned: the snapshot total plus any extra-km charge. */
const EARNED = 'b.total + coalesce(b.extra_km_charge, 0)';

/** Completed trips returned in [$2, $3] for dealership $1 (PRD 5.11: dated by return date). */
const EARNINGS_WHERE = `b.dealership_id = $1 AND b.status = '${BOOKING_STATUSES.COMPLETED}'
  AND b.end_date BETWEEN $2::date AND $3::date`;

const vehicleOf = (r) => ({
  id: r.vehicle_id,
  make: r.make,
  model: r.model,
  variant: r.variant,
  year: r.year,
});

/**
 * Pending requests and today's handovers.
 * @param {string} dealershipId
 * @param {string} today
 */
export async function findTodayCounts(dealershipId, today, client) {
  const { rows } = await query(
    `SELECT
       count(*) FILTER (WHERE status = 'pending')::integer AS pending,
       count(*) FILTER (WHERE status = 'confirmed' AND start_date = $2::date)::integer AS pickups,
       count(*) FILTER (WHERE status = 'active' AND end_date = $2::date)::integer AS returns
     FROM bookings WHERE dealership_id = $1`,
    [dealershipId, today],
    client,
  );
  return rows[0];
}

/**
 * Booked and available car-days in [from, to] for each listed or paused car.
 * Available = days in the window minus blackout days; booked = accepted trips.
 * @param {string} dealershipId
 * @param {string} from
 * @param {string} to
 * @returns {Promise<{ vehicleId: string, bookedDays: number, availableDays: number }[]>}
 */
export async function findUtilisation(dealershipId, from, to, client) {
  const { rows } = await query(
    `SELECT v.id,
       (SELECT coalesce(sum(${sharedDaysSql('b.start_date', 'b.end_date', '$2::date', '$3::date')}), 0)
          FROM bookings b
          WHERE b.vehicle_id = v.id AND b.status = ANY($4::booking_status[]))::integer AS booked,
       ($3::date - $2::date + 1
        - (SELECT coalesce(sum(${sharedDaysSql('k.start_date', 'k.end_date', '$2::date', '$3::date')}), 0)
             FROM availability_blocks k WHERE k.vehicle_id = v.id))::integer AS available
     FROM vehicles v
     WHERE v.dealership_id = $1 AND v.status = ANY($5::vehicle_status[])`,
    [dealershipId, from, to, UTILISED_BOOKING_STATUSES, UTILISATION_VEHICLE_STATUSES],
    client,
  );
  return rows.map((r) => ({ vehicleId: r.id, bookedDays: r.booked, availableDays: r.available }));
}

/**
 * Earnings per calendar month ('YYYY-MM') in [from, to]; months without trips are absent.
 * @returns {Promise<{ month: string, total: number, trips: number }[]>}
 */
export async function findEarningsByMonth(dealershipId, from, to, client) {
  const { rows } = await query(
    `SELECT to_char(b.end_date, 'YYYY-MM') AS month,
       sum(${EARNED})::bigint AS total, count(*)::integer AS trips
     FROM bookings b WHERE ${EARNINGS_WHERE}
     GROUP BY 1 ORDER BY 1`,
    [dealershipId, from, to],
    client,
  );
  return rows.map((r) => ({ month: r.month, total: Number(r.total), trips: r.trips }));
}

/** Earnings per car, highest first. */
export async function findEarningsByVehicle(dealershipId, from, to, client) {
  const { rows } = await query(
    `SELECT v.id AS vehicle_id, v.make, v.model, v.variant, v.year,
       sum(${EARNED})::bigint AS total, count(*)::integer AS trips, sum(b.days)::integer AS days
     FROM bookings b JOIN vehicles v ON v.id = b.vehicle_id
     WHERE ${EARNINGS_WHERE}
     GROUP BY v.id ORDER BY total DESC, v.id`,
    [dealershipId, from, to],
    client,
  );
  return rows.map((r) => ({
    vehicle: vehicleOf(r),
    total: Number(r.total),
    trips: r.trips,
    days: r.days,
  }));
}

/** Earnings per payment method. @returns {Promise<Record<string, number>>} */
export async function findEarningsByMethod(dealershipId, from, to, client) {
  const { rows } = await query(
    `SELECT b.payment_method, sum(${EARNED})::bigint AS total
     FROM bookings b WHERE ${EARNINGS_WHERE}
     GROUP BY 1`,
    [dealershipId, from, to],
    client,
  );
  return Object.fromEntries(rows.map((r) => [r.payment_method, Number(r.total)]));
}

/** Every completed trip in the range, oldest return first (CSV rows). */
export async function findEarningLines(dealershipId, from, to, client) {
  const { rows } = await query(
    `SELECT b.reference, b.end_date::text AS end_date, b.days, b.payment_method, b.total,
       coalesce(b.extra_km_charge, 0) AS extra_km_charge, ${EARNED} AS earned,
       v.id AS vehicle_id, v.make, v.model, v.variant, v.year, u.full_name
     FROM bookings b
     JOIN vehicles v ON v.id = b.vehicle_id
     JOIN users u ON u.id = b.customer_id
     WHERE ${EARNINGS_WHERE}
     ORDER BY b.end_date, b.reference`,
    [dealershipId, from, to],
    client,
  );
  return rows.map((r) => ({
    reference: r.reference,
    returnDate: r.end_date,
    vehicle: vehicleOf(r),
    customerName: r.full_name,
    days: r.days,
    paymentMethod: r.payment_method,
    total: r.total,
    extraKmCharge: r.extra_km_charge,
    earned: r.earned,
  }));
}

/** Confirmed trips starting today and active trips ending today. */
export async function findAgenda(dealershipId, today, client) {
  const { rows } = await query(
    `SELECT b.id, b.reference, b.status, b.start_date::text AS start_date,
       b.end_date::text AS end_date, b.with_driver,
       v.id AS vehicle_id, v.make, v.model, v.variant, v.year,
       u.full_name, u.phone
     FROM bookings b
     JOIN vehicles v ON v.id = b.vehicle_id
     JOIN users u ON u.id = b.customer_id
     WHERE b.dealership_id = $1
       AND ((b.status = 'confirmed' AND b.start_date = $2::date)
         OR (b.status = 'active' AND b.end_date = $2::date))
     ORDER BY (b.status = 'confirmed') DESC, b.reference`,
    [dealershipId, today],
    client,
  );
  return rows.map((r) => ({
    bookingId: r.id,
    reference: r.reference,
    status: r.status,
    startDate: r.start_date,
    endDate: r.end_date,
    withDriver: r.with_driver,
    vehicle: vehicleOf(r),
    customer: { fullName: r.full_name, phone: r.phone },
  }));
}

/**
 * Requests made at or before `createdBefore` that are still unanswered.
 * @param {Date} createdBefore
 */
export async function findExpiringRequests(dealershipId, createdBefore, client) {
  const { rows } = await query(
    `SELECT b.id, b.reference, b.created_at,
       v.id AS vehicle_id, v.make, v.model, v.variant, v.year
     FROM bookings b JOIN vehicles v ON v.id = b.vehicle_id
     WHERE b.dealership_id = $1 AND b.status = 'pending' AND b.created_at <= $2
     ORDER BY b.created_at`,
    [dealershipId, createdBefore],
    client,
  );
  return rows.map((r) => ({
    bookingId: r.id,
    reference: r.reference,
    createdAt: r.created_at,
    vehicle: vehicleOf(r),
  }));
}

/** Draft, listed or paused cars with no photo yet. */
export async function findCarsWithoutPhotos(dealershipId, client) {
  const { rows } = await query(
    `SELECT v.id AS vehicle_id, v.make, v.model, v.variant, v.year, v.status
     FROM vehicles v
     WHERE v.dealership_id = $1 AND v.status = ANY($2::vehicle_status[])
       AND NOT EXISTS (SELECT 1 FROM vehicle_images i WHERE i.vehicle_id = v.id)
     ORDER BY v.updated_at DESC, v.id`,
    [dealershipId, CALENDAR_VEHICLE_STATUSES],
    client,
  );
  return rows.map((r) => ({ vehicle: { ...vehicleOf(r), status: r.status } }));
}

/**
 * Reviews at or below `maxRating` written since `since`, newest first.
 * @param {number} maxRating
 * @param {Date} since
 */
export async function findLowRatings(dealershipId, maxRating, since, client) {
  const { rows } = await query(
    `SELECT r.id, r.rating, r.created_at, r.dealer_reply IS NOT NULL AS replied,
       v.id AS vehicle_id, v.make, v.model, v.variant, v.year
     FROM reviews r JOIN vehicles v ON v.id = r.vehicle_id
     WHERE r.dealership_id = $1 AND r.rating <= $2 AND r.created_at >= $3
     ORDER BY r.created_at DESC`,
    [dealershipId, maxRating, since],
    client,
  );
  return rows.map((r) => ({
    reviewId: r.id,
    rating: r.rating,
    createdAt: r.created_at,
    replied: r.replied,
    vehicle: vehicleOf(r),
  }));
}

/** Average rating and count for the dealership. */
export async function findRating(dealershipId, client) {
  const { rows } = await query(
    `SELECT review_count, avg_rating FROM dealership_stats WHERE dealership_id = $1`,
    [dealershipId],
    client,
  );
  const row = rows[0];
  return {
    count: row?.review_count ?? 0,
    average: row?.avg_rating == null ? null : Number(row.avg_rating),
  };
}

/** Calendar rows: the dealer's draft, listed and paused cars. */
export async function findCalendarVehicles(dealershipId, client) {
  const { rows } = await query(
    `SELECT v.id AS vehicle_id, v.make, v.model, v.variant, v.year, v.status
     FROM vehicles v
     WHERE v.dealership_id = $1 AND v.status = ANY($2::vehicle_status[])
     ORDER BY (v.status = '${VEHICLE_STATUSES.ACTIVE}') DESC, v.make, v.model, v.year, v.id`,
    [dealershipId, CALENDAR_VEHICLE_STATUSES],
    client,
  );
  return rows.map((r) => ({ ...vehicleOf(r), status: r.status }));
}

/** Bookings on the dealer's cars that touch [from, to]. */
export async function findCalendarBookings(dealershipId, from, to, client) {
  const { rows } = await query(
    `SELECT b.id, b.reference, b.status, b.vehicle_id, b.start_date::text AS start_date,
       b.end_date::text AS end_date, u.full_name
     FROM bookings b JOIN users u ON u.id = b.customer_id
     WHERE b.dealership_id = $1 AND b.status = ANY($4::booking_status[])
       AND daterange(b.start_date, b.end_date, '[]') && daterange($2::date, $3::date, '[]')
     ORDER BY b.start_date, b.id`,
    [dealershipId, from, to, CALENDAR_BOOKING_STATUSES],
    client,
  );
  return rows.map((r) => ({
    id: r.id,
    reference: r.reference,
    status: r.status,
    vehicleId: r.vehicle_id,
    startDate: r.start_date,
    endDate: r.end_date,
    customerName: r.full_name,
  }));
}

/** Blackouts on the dealer's cars that touch [from, to]. */
export async function findCalendarBlocks(dealershipId, from, to, client) {
  const { rows } = await query(
    `SELECT k.id, k.vehicle_id, k.start_date::text AS start_date,
       k.end_date::text AS end_date, k.reason
     FROM availability_blocks k JOIN vehicles v ON v.id = k.vehicle_id
     WHERE v.dealership_id = $1
       AND daterange(k.start_date, k.end_date, '[]') && daterange($2::date, $3::date, '[]')
     ORDER BY k.start_date, k.id`,
    [dealershipId, from, to],
    client,
  );
  return rows.map((r) => ({
    id: r.id,
    vehicleId: r.vehicle_id,
    startDate: r.start_date,
    endDate: r.end_date,
    reason: r.reason,
  }));
}
