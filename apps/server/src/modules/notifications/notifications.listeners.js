/**
 * Turns booking, review and listing events into notifications inside the emitting transaction
 * (PRD 5.13, ARCHITECTURE 6.5): if the insert fails, the status change rolls back
 * with it, so a change is never left unannounced.
 */
import {
  BOOKING_RULES,
  bookingNotification,
  DOMAIN_EVENTS as E,
  expiringNotification,
  reviewNotification,
  reviewReplyNotification,
  ROLES,
  vehicleRemovedNotification,
  vehicleTitle,
} from '@autolink/shared';

import {
  findBookingContext,
  findReviewContext,
  findVehicleContext,
  insertNotification,
} from './notifications.repository.js';

/** Events whose payload is a status change: { bookingId, from, to, actor }. */
const STATUS_CHANGE_EVENTS = [
  E.BOOKING_REQUESTED,
  E.BOOKING_CONFIRMED,
  E.BOOKING_DECLINED,
  E.BOOKING_CANCELLED,
  E.BOOKING_EXPIRED,
  E.BOOKING_STARTED,
  E.BOOKING_COMPLETED,
];

async function loadContext(bookingId, client) {
  const context = await findBookingContext(bookingId, client);
  if (!context) throw new Error(`Notification for unknown booking ${bookingId}.`);
  return { ...context, car: vehicleTitle(context.vehicle) };
}

async function loadReviewContext(reviewId, client) {
  const context = await findReviewContext(reviewId, client);
  if (!context) throw new Error(`Notification for unknown review ${reviewId}.`);
  return { ...context, car: vehicleTitle(context.vehicle) };
}

async function deliver(draft, context, client) {
  if (!draft) return;
  const userId = draft.recipient === ROLES.DEALER ? context.dealerUserId : context.customerId;
  await insertNotification({ userId, ...draft }, client);
}

/**
 * Registers the listeners on a bus. The app registers once on its shared bus.
 * @param {ReturnType<typeof import('../../lib/events.js').createEventBus>} bus
 */
export function registerNotificationListeners(bus) {
  for (const eventName of STATUS_CHANGE_EVENTS) {
    bus.onInTx(eventName, async ({ bookingId, from, to, actor }, client) => {
      const context = await loadContext(bookingId, client);
      await deliver(bookingNotification({ from, to, actorRole: actor }, context), context, client);
    });
  }
  bus.onInTx(E.BOOKING_EXPIRING, async ({ bookingId }, client) => {
    const context = await loadContext(bookingId, client);
    await deliver(
      expiringNotification(context, BOOKING_RULES.EXPIRY_WARNING_HOURS),
      context,
      client,
    );
  });
  bus.onInTx(E.REVIEW_CREATED, async ({ reviewId }, client) => {
    const context = await loadReviewContext(reviewId, client);
    await deliver(reviewNotification(context), context, client);
  });
  bus.onInTx(E.REVIEW_REPLIED, async ({ reviewId }, client) => {
    const context = await loadReviewContext(reviewId, client);
    await deliver(reviewReplyNotification(context), context, client);
  });
  bus.onInTx(E.VEHICLE_REMOVED, async ({ vehicleId, cancelledCount }, client) => {
    const context = await findVehicleContext(vehicleId, client);
    if (!context) throw new Error(`Notification for unknown vehicle ${vehicleId}.`);
    const car = vehicleTitle(context.vehicle);
    await deliver(vehicleRemovedNotification({ car, cancelledCount }), context, client);
  });
}
