/**
 * Bookings SQL: bookings, their status events and payments. Rows are converted
 * to camelCase here; rules live in the service.
 */
import { query } from '../../db/pool.js';

/**
 * @typedef {object} NewBooking
 * @property {string} reference
 * @property {string} vehicleId
 * @property {string} customerId
 * @property {string} dealershipId
 * @property {string} startDate
 * @property {string} endDate
 * @property {string} status
 * @property {string} paymentMethod
 * @property {string} idempotencyKey
 * @property {import('@autolink/shared').Quote} quote the price snapshot
 */

/**
 * @param {NewBooking} booking
 * @param {import('pg').ClientBase} client
 * @returns {Promise<string>} the new booking id
 */
export async function insertBooking(booking, client) {
  const { quote: q } = booking;
  const { rows } = await query(
    `INSERT INTO bookings (
       reference, vehicle_id, customer_id, dealership_id, start_date, end_date, days,
       with_driver, status, payment_method, daily_rate, driver_fee_per_day, discount_pct,
       car_subtotal, discount_amount, driver_total, total, deposit_amount, km_per_day,
       extra_km_fee, idempotency_key)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17,
       $18, $19, $20, $21)
     RETURNING id`,
    [
      booking.reference,
      booking.vehicleId,
      booking.customerId,
      booking.dealershipId,
      booking.startDate,
      booking.endDate,
      q.days,
      q.withDriver,
      booking.status,
      booking.paymentMethod,
      q.dailyRate,
      q.driverFeePerDay,
      q.discountPct,
      q.carSubtotal,
      q.discountAmount,
      q.driverTotal,
      q.total,
      q.depositAmount,
      q.kmPerDay,
      q.extraKmFee,
      booking.idempotencyKey,
    ],
    client,
  );
  return rows[0].id;
}

/**
 * @param {{ bookingId: string, fromStatus: string | null, toStatus: string,
 *   actorId: string | null, actorRole: string, note?: string | null }} event
 * @param {import('pg').ClientBase} client
 */
export async function insertBookingEvent(event, client) {
  await query(
    `INSERT INTO booking_events (booking_id, from_status, to_status, actor_id, actor_role, note)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      event.bookingId,
      event.fromStatus,
      event.toStatus,
      event.actorId,
      event.actorRole,
      event.note ?? null,
    ],
    client,
  );
}

/**
 * @param {{ bookingId: string, method: string, amount: number, status: string,
 *   cardLast4: string | null, reference: string }} payment
 * @param {import('pg').ClientBase} client
 */
export async function insertPayment(payment, client) {
  await query(
    `INSERT INTO payments (booking_id, method, amount, status, card_last4, reference)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      payment.bookingId,
      payment.method,
      payment.amount,
      payment.status,
      payment.cardLast4,
      payment.reference,
    ],
    client,
  );
}

/**
 * The booking this customer already made with this idempotency key, if any.
 * @param {string} customerId
 * @param {string} idempotencyKey
 * @param {import('pg').ClientBase} [client]
 * @returns {Promise<string | null>}
 */
export async function findBookingIdByIdempotencyKey(customerId, idempotencyKey, client) {
  const { rows } = await query(
    `SELECT id FROM bookings WHERE customer_id = $1 AND idempotency_key = $2`,
    [customerId, idempotencyKey],
    client,
  );
  return rows[0]?.id ?? null;
}

/** The price snapshot in the shape of shared quote(). */
const toPrice = (r) => ({
  days: r.days,
  withDriver: r.with_driver,
  dailyRate: r.daily_rate,
  carSubtotal: r.car_subtotal,
  discountPct: r.discount_pct,
  discountAmount: r.discount_amount,
  driverFeePerDay: r.driver_fee_per_day,
  driverTotal: r.driver_total,
  total: r.total,
  depositAmount: r.deposit_amount,
  kmPerDay: r.km_per_day,
  kmIncluded: r.km_per_day * r.days,
  extraKmFee: r.extra_km_fee,
});

/** @param {Record<string, any>} r */
const toBookingRecord = (r) => ({
  id: r.id,
  reference: r.reference,
  status: r.status,
  startDate: r.start_date,
  endDate: r.end_date,
  withDriver: r.with_driver,
  paymentMethod: r.payment_method,
  price: toPrice(r),
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  respondedAt: r.responded_at,
  completedAt: r.completed_at,
  startOdometer: r.start_odometer,
  endOdometer: r.end_odometer,
  extraKmCharge: r.extra_km_charge,
  declineReason: r.decline_reason,
  cancelReason: r.cancel_reason,
  cancelledBy: r.cancelled_by,
  customerId: r.customer_id,
  dealerUserId: r.dealer_user_id,
  vehicle: {
    id: r.vehicle_id,
    make: r.make,
    model: r.model,
    variant: r.variant,
    year: r.year,
    category: r.category,
    transmission: r.transmission,
    seats: r.seats,
    city: r.vehicle_city,
    pickupArea: r.pickup_area,
    coverKeys: r.key_400 ? { 400: r.key_400, 800: r.key_800 } : null,
  },
  dealership: {
    id: r.dealership_id,
    businessName: r.business_name,
    logoUrl: r.logo_url,
    addressLine: r.address_line,
    area: r.dealer_area,
    city: r.dealer_city,
    phone: r.dealer_phone,
  },
  customer: { id: r.customer_id, fullName: r.full_name, email: r.email, phone: r.customer_phone },
  payment: r.payment_reference
    ? {
        method: r.payment_method,
        amount: r.payment_amount,
        status: r.payment_status,
        cardLast4: r.card_last4,
        reference: r.payment_reference,
      }
    : null,
});

/**
 * One booking with its car, dealership, customer and payment.
 * @param {string} id
 * @param {import('pg').ClientBase} [client]
 */
export async function findBookingRecord(id, client) {
  const { rows } = await query(
    `SELECT b.*,
       v.make, v.model, v.variant, v.year, v.category, v.transmission, v.seats,
       v.city AS vehicle_city, v.pickup_area,
       img.key_400, img.key_800,
       d.user_id AS dealer_user_id, d.business_name, d.logo_url, d.address_line,
       d.area AS dealer_area, d.city AS dealer_city, d.phone AS dealer_phone,
       u.full_name, u.email, u.phone AS customer_phone,
       p.amount AS payment_amount, p.status AS payment_status, p.card_last4,
       p.reference AS payment_reference,
       (SELECT max(e.created_at) FROM booking_events e
         WHERE e.booking_id = b.id AND e.to_status = 'completed') AS completed_at
     FROM bookings b
     JOIN vehicles v ON v.id = b.vehicle_id
     JOIN dealerships d ON d.id = b.dealership_id
     JOIN users u ON u.id = b.customer_id
     LEFT JOIN vehicle_images img ON img.vehicle_id = v.id AND img.position = 0
     LEFT JOIN payments p ON p.booking_id = b.id
     WHERE b.id = $1`,
    [id],
    client,
  );
  return rows[0] ? toBookingRecord(rows[0]) : null;
}

/**
 * The booking's status history, oldest first.
 * @param {string} bookingId
 * @param {import('pg').ClientBase} [client]
 */
export async function findBookingEvents(bookingId, client) {
  const { rows } = await query(
    `SELECT from_status, to_status, actor_role, note, created_at
     FROM booking_events WHERE booking_id = $1 ORDER BY created_at, id`,
    [bookingId],
    client,
  );
  return rows.map((r) => ({
    fromStatus: r.from_status,
    toStatus: r.to_status,
    actorRole: r.actor_role,
    note: r.note,
    createdAt: r.created_at,
  }));
}
