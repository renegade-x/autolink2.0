/**
 * Booking status changes (PRD 5.8, ARCHITECTURE 9.2): the shared status machine
 * decides which moves exist; this service adds ownership, time rules, odometer
 * and extra-km charge, payment side effects, the event row and the domain event.
 * Every change runs in one transaction with the booking and payment rows locked.
 */
import {
  ACTORS,
  BOOKING_STATUSES as S,
  DOMAIN_EVENTS,
  ERROR_CODES,
  extraKmCharge,
  findTransition,
  formatDate,
  formatDateTime,
  cancellationDeadline,
  isCancellationOpen,
  isPickupDayReached,
  isRequestOpen,
  paymentStatusAfter,
  ROLES,
} from '@autolink/shared';

import { withTransaction } from '../../db/tx.js';
import { conflict, forbidden, notFound, unprocessable } from '../../lib/AppError.js';
import { events } from '../../lib/events.js';
import { now } from '../../lib/time.js';
import { insertBookingEvent } from './bookings.repository.js';
import { getBooking } from './bookings.service.js';
import * as repo from './bookings.status.repository.js';

/** The domain event each new status announces. */
const STATUS_EVENTS = Object.freeze({
  [S.CONFIRMED]: DOMAIN_EVENTS.BOOKING_CONFIRMED,
  [S.DECLINED]: DOMAIN_EVENTS.BOOKING_DECLINED,
  [S.CANCELLED]: DOMAIN_EVENTS.BOOKING_CANCELLED,
  [S.EXPIRED]: DOMAIN_EVENTS.BOOKING_EXPIRED,
  [S.ACTIVE]: DOMAIN_EVENTS.BOOKING_STARTED,
  [S.COMPLETED]: DOMAIN_EVENTS.BOOKING_COMPLETED,
});

/**
 * @typedef {object} StatusChange
 * @property {string} to
 * @property {string} [reason]
 * @property {number} [odometer]
 */

const fieldError = (path, message) =>
  unprocessable('Please check the highlighted fields.', [{ path, message }]);

/** Which side of the booking the user is on; 403 for anyone else. */
function actorFor(user, booking) {
  if (user.role === ROLES.CUSTOMER && booking.customerId === user.id) return ACTORS.CUSTOMER;
  if (user.role === ROLES.DEALER && booking.dealerUserId === user.id) return ACTORS.DEALER;
  throw forbidden();
}

/** Time rules the status machine leaves to the server (PRD 5.8). */
function checkTiming(booking, to, actor, at) {
  const answering = booking.status === S.PENDING && actor === ACTORS.DEALER;
  if (answering && !isRequestOpen(booking.createdAt, at)) {
    throw conflict(
      'This request has expired and can no longer be answered.',
      ERROR_CODES.REQUEST_EXPIRED,
    );
  }
  const customerCancelsConfirmed =
    to === S.CANCELLED && actor === ACTORS.CUSTOMER && booking.status === S.CONFIRMED;
  if (customerCancelsConfirmed && !isCancellationOpen(booking.startDate, at)) {
    const deadline = formatDateTime(cancellationDeadline(booking.startDate));
    throw conflict(
      `Free cancellation ended on ${deadline}. Contact the dealership to change this trip.`,
      ERROR_CODES.CANCELLATION_CLOSED,
    );
  }
  if (to === S.ACTIVE && !isPickupDayReached(booking.startDate, at)) {
    throw conflict(
      `You can mark this car picked up from ${formatDate(booking.startDate)}.`,
      ERROR_CODES.PICKUP_TOO_EARLY,
    );
  }
}

/** Columns the move sets besides the status; checks reason and odometer. */
function fieldsFor(booking, transition, change, at) {
  const { to, reason, odometer } = change;
  const fields = { status: to };
  if (transition.requiresReason && !reason) throw fieldError('reason', 'Enter a reason.');
  if (transition.requiresOdometer && odometer === undefined) {
    throw fieldError('odometer', 'Enter the odometer reading.');
  }
  if (booking.status === S.PENDING && transition.actor === ACTORS.DEALER) fields.respondedAt = at;
  if (to === S.DECLINED) fields.declineReason = reason;
  if (to === S.CANCELLED) {
    fields.cancelledBy = transition.actor;
    fields.cancelReason = reason ?? null;
  }
  if (to === S.ACTIVE) fields.startOdometer = odometer;
  if (to === S.COMPLETED) {
    if (odometer < booking.startOdometer) {
      throw fieldError(
        'odometer',
        `The return reading must be at least the pickup reading (${booking.startOdometer} km).`,
      );
    }
    fields.endOdometer = odometer;
    fields.extraKmCharge = extraKmCharge({
      startOdometer: booking.startOdometer,
      endOdometer: odometer,
      kmPerDay: booking.kmPerDay,
      days: booking.days,
      extraKmFee: booking.extraKmFee,
    });
  }
  return fields;
}

/**
 * Applies one allowed move to a locked booking inside the caller's transaction.
 * @param {import('./bookings.status.repository.js').LockedBooking} booking
 * @param {StatusChange} change
 * @param {{ actor: string, actorId: string | null }} who
 * @param {import('pg').ClientBase} client
 */
async function applyChange(booking, change, { actor, actorId }, client) {
  const transition = findTransition(booking.status, change.to, actor);
  if (!transition) {
    throw conflict(
      'This action is not available for this booking any more.',
      ERROR_CODES.INVALID_TRANSITION,
    );
  }
  const at = now();
  checkTiming(booking, change.to, actor, at);
  await repo.updateBookingStatus(booking.id, fieldsFor(booking, transition, change, at), client);

  const paymentStatus = paymentStatusAfter(change.to, booking.payment);
  if (paymentStatus) await repo.updatePaymentStatus(booking.id, paymentStatus, client);

  await insertBookingEvent(
    {
      bookingId: booking.id,
      fromStatus: booking.status,
      toStatus: change.to,
      actorId,
      actorRole: actor,
      note: change.reason ?? null,
    },
    client,
  );
  await events.emit(
    STATUS_EVENTS[change.to],
    { bookingId: booking.id, from: booking.status, to: change.to, actor },
    client,
  );
}

/**
 * POST /bookings/:id/status for the booking's customer or dealer.
 * @param {{ id: string, role: string }} user
 * @param {string} bookingId
 * @param {StatusChange} change
 */
export async function changeBookingStatus(user, bookingId, change) {
  await withTransaction(async (client) => {
    const booking = await repo.lockBooking(bookingId, client);
    if (!booking) throw notFound('This booking was not found.');
    const actor = actorFor(user, booking);
    await applyChange(booking, change, { actor, actorId: user.id }, client);
  });
  return getBooking(user, bookingId);
}

/**
 * Expires one unanswered request (system). Returns false when it was answered,
 * cancelled or expired meanwhile, so two job runs never process it twice.
 * @param {string} bookingId
 * @returns {Promise<boolean>}
 */
export function expireRequest(bookingId) {
  return withTransaction(async (client) => {
    const booking = await repo.lockBooking(bookingId, client);
    if (booking?.status !== S.PENDING || isRequestOpen(booking.createdAt, now())) return false;
    await applyChange(booking, { to: S.EXPIRED }, { actor: ACTORS.SYSTEM, actorId: null }, client);
    return true;
  });
}

/**
 * Cancels every pending or confirmed booking of a car as the system, inside the
 * caller's transaction (admin removal). Each one refunds or voids its payment,
 * records an event and tells the customer. Active trips are left to finish.
 * @param {string} vehicleId the car, already locked by the caller
 * @param {string} reason stored as the cancel reason
 * @param {import('pg').ClientBase} client
 * @returns {Promise<number>} how many bookings were cancelled
 */
export async function cancelOpenBookingsForVehicle(vehicleId, reason, client) {
  const ids = await repo.findBookingIdsForVehicle(vehicleId, [S.PENDING, S.CONFIRMED], client);
  for (const id of ids) {
    const booking = await repo.lockBooking(id, client);
    await applyChange(
      booking,
      { to: S.CANCELLED, reason },
      { actor: ACTORS.SYSTEM, actorId: null },
      client,
    );
  }
  return ids.length;
}
