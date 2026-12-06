/**
 * Booking creation and reads (PRD 5.7-5.9, ARCHITECTURE 9.1). Creation runs in
 * one transaction with the car row locked, so two customers can never hold the
 * same days; the exclusion constraint is the last guard.
 */
import {
  ACTORS,
  BOOKING_STATUSES,
  DOMAIN_EVENTS,
  ERROR_CODES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  quote,
  REFERENCE_CODES,
  ROLES,
  VEHICLE_STATUSES,
} from '@autolink/shared';

import { BOOKING_OVERLAP_MESSAGE, PG_CODES } from '../../db/errors.js';
import { withTransaction } from '../../db/tx.js';
import { conflict, forbidden, notFound } from '../../lib/AppError.js';
import { events } from '../../lib/events.js';
import { randomCode } from '../../lib/randomCode.js';
import { getStorage } from '../../lib/storage.js';
import { getBookingReview } from '../reviews/index.js';
import { assertDriverChoice, isVehicleFree, lockVehicle } from '../vehicles/index.js';
import * as repo from './bookings.repository.js';

/** A fresh reference rarely collides; retry the whole transaction a few times if it does. */
const REFERENCE_ATTEMPTS = 3;
const REFERENCE_CONSTRAINTS = new Set(['bookings_reference_key', 'payments_reference_key']);
const IDEMPOTENCY_CONSTRAINT = 'bookings_customer_idempotency_key';

/**
 * @typedef {object} BookingRequest
 * @property {string} vehicleId
 * @property {string} from
 * @property {string} to
 * @property {boolean} withDriver
 * @property {'card' | 'cash'} paymentMethod
 * @property {string | null} cardLast4
 */

/** Instant-book cars confirm at once; others wait for the dealer (PRD 5.8). */
function initialStatuses(vehicle, paymentMethod) {
  const status = vehicle.instantBook ? BOOKING_STATUSES.CONFIRMED : BOOKING_STATUSES.PENDING;
  if (paymentMethod === PAYMENT_METHODS.CASH) {
    return { status, paymentStatus: PAYMENT_STATUSES.DUE_AT_PICKUP };
  }
  const paid = status === BOOKING_STATUSES.CONFIRMED;
  return { status, paymentStatus: paid ? PAYMENT_STATUSES.PAID : PAYMENT_STATUSES.AUTHORISED };
}

/** The car, locked, after the checks that make it bookable for these dates. */
async function lockBookableVehicle({ vehicleId, from, to, withDriver }, client) {
  const vehicle = await lockVehicle(vehicleId, client);
  if (!vehicle) throw notFound('This car was not found.');
  if (vehicle.status !== VEHICLE_STATUSES.ACTIVE) {
    throw conflict('This car is not taking bookings right now.', ERROR_CODES.VEHICLE_NOT_BOOKABLE);
  }
  assertDriverChoice(vehicle, withDriver);
  if (!(await isVehicleFree(vehicleId, from, to, client))) {
    throw conflict(BOOKING_OVERLAP_MESSAGE, ERROR_CODES.BOOKING_OVERLAP);
  }
  return vehicle;
}

/**
 * One attempt: lock, check, snapshot the price, write booking + event + payment.
 * @returns {Promise<{ id: string, created: boolean }>}
 */
function createInTransaction(customerId, idempotencyKey, request) {
  return withTransaction(async (client) => {
    const vehicle = await lockBookableVehicle(request, client);
    // Same key while another request held the lock: that one already booked.
    const existingId = await repo.findBookingIdByIdempotencyKey(customerId, idempotencyKey, client);
    if (existingId) return { id: existingId, created: false };

    const price = quote({ vehicle, ...request });
    const { status, paymentStatus } = initialStatuses(vehicle, request.paymentMethod);
    const id = await repo.insertBooking(
      {
        reference: `${REFERENCE_CODES.BOOKING_PREFIX}${randomCode(REFERENCE_CODES.BOOKING_LENGTH)}`,
        vehicleId: vehicle.id,
        customerId,
        dealershipId: vehicle.dealershipId,
        startDate: request.from,
        endDate: request.to,
        status,
        paymentMethod: request.paymentMethod,
        idempotencyKey,
        quote: price,
      },
      client,
    );
    await repo.insertBookingEvent(
      {
        bookingId: id,
        fromStatus: null,
        toStatus: status,
        actorId: customerId,
        actorRole: ACTORS.CUSTOMER,
      },
      client,
    );
    await repo.insertPayment(
      {
        bookingId: id,
        method: request.paymentMethod,
        amount: price.total,
        status: paymentStatus,
        cardLast4: request.cardLast4,
        reference: `${REFERENCE_CODES.PAYMENT_PREFIX}${randomCode(REFERENCE_CODES.PAYMENT_LENGTH)}`,
      },
      client,
    );
    const eventName =
      status === BOOKING_STATUSES.CONFIRMED
        ? DOMAIN_EVENTS.BOOKING_CONFIRMED
        : DOMAIN_EVENTS.BOOKING_REQUESTED;
    await events.emit(
      eventName,
      {
        bookingId: id,
        from: null,
        to: status,
        actor: ACTORS.CUSTOMER,
        customerId,
        dealershipId: vehicle.dealershipId,
        vehicleId: vehicle.id,
      },
      client,
    );
    return { id, created: true };
  });
}

const isUniqueViolation = (error, matches) =>
  error?.code === PG_CODES.UNIQUE_VIOLATION && matches(error.constraint);

/**
 * Creates a booking, or returns the one this customer already made with the key.
 * @param {string} customerId
 * @param {string} idempotencyKey
 * @param {BookingRequest} request
 * @returns {Promise<{ booking: ReturnType<typeof toBookingView>, created: boolean }>}
 */
export async function createBooking(customerId, idempotencyKey, request) {
  const existingId = await repo.findBookingIdByIdempotencyKey(customerId, idempotencyKey);
  if (existingId) return { booking: await loadView(existingId), created: false };

  for (let attempt = 1; ; attempt += 1) {
    try {
      const { id, created } = await createInTransaction(customerId, idempotencyKey, request);
      return { booking: await loadView(id), created };
    } catch (error) {
      if (isUniqueViolation(error, (name) => name === IDEMPOTENCY_CONSTRAINT)) {
        const id = await repo.findBookingIdByIdempotencyKey(customerId, idempotencyKey);
        return { booking: await loadView(id), created: false };
      }
      const collided = isUniqueViolation(error, (name) => REFERENCE_CONSTRAINTS.has(name));
      if (!collided || attempt >= REFERENCE_ATTEMPTS) throw error;
    }
  }
}

/**
 * Public URLs for a car's cover keys.
 * @param {{ 400: string, 800: string } | null} keys
 */
export function coverUrls(keys) {
  if (!keys) return null;
  const storage = getStorage();
  return { 400: storage.url(keys[400]), 800: storage.url(keys[800]) };
}

/**
 * The booking as the API returns it.
 * @param {NonNullable<Awaited<ReturnType<typeof repo.findBookingRecord>>>} record
 */
function toBookingView(record) {
  const { dealerUserId: _dealer, customerId: _customer, vehicle, ...booking } = record;
  const { coverKeys, ...car } = vehicle;
  return { ...booking, vehicle: { ...car, coverUrls: coverUrls(coverKeys) } };
}

async function loadView(id) {
  return toBookingView(await repo.findBookingRecord(id));
}

/**
 * The booking for its customer or the owning dealer; 403 for anyone else.
 * @param {{ id: string, role: string }} user
 * @param {string} bookingId
 * @param {{ customerOnly?: boolean }} [options]
 */
async function loadForUser(user, bookingId, { customerOnly = false } = {}) {
  const record = await repo.findBookingRecord(bookingId);
  if (!record) throw notFound('This booking was not found.');
  const isCustomer = user.role === ROLES.CUSTOMER && record.customerId === user.id;
  const isDealer = user.role === ROLES.DEALER && record.dealerUserId === user.id;
  if (!isCustomer && (customerOnly || !isDealer)) throw forbidden();
  return record;
}

/**
 * GET /bookings/:id: the booking with its status history and its review (if any).
 * @param {{ id: string, role: string }} user
 * @param {string} bookingId
 */
export async function getBooking(user, bookingId) {
  const record = await loadForUser(user, bookingId);
  const [history, review] = await Promise.all([
    repo.findBookingEvents(bookingId),
    getBookingReview(bookingId),
  ]);
  return { ...toBookingView(record), events: history, review };
}

/**
 * GET /bookings/:id/receipt: the customer's own receipt (PRD 5.9).
 * @param {{ id: string, role: string }} user
 * @param {string} bookingId
 */
export async function getReceipt(user, bookingId) {
  return toBookingView(await loadForUser(user, bookingId, { customerOnly: true }));
}
