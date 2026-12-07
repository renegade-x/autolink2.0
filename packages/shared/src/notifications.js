/**
 * Who hears about each domain event and what they read (PRD 5.13). Used by the
 * server's notification listeners and by the seed, so both read the same.
 */
import { ACTORS, BOOKING_STATUSES as S, DOMAIN_EVENTS as E, ROLES } from './constants.js';
import { formatDate, formatRange } from './format.js';

/**
 * @typedef {object} NotificationDraft
 * @property {'customer' | 'dealer'} recipient
 * @property {string} type a DOMAIN_EVENTS value
 * @property {string} title
 * @property {string} body
 * @property {string} link app path the notification opens
 */

/**
 * @typedef {object} BookingNotificationContext
 * @property {string} bookingId
 * @property {string} car e.g. "2023 Honda Civic RS Turbo"
 * @property {string} dealer dealership name
 * @property {string} customerName
 * @property {string} startDate YYYY-MM-DD
 * @property {string} endDate YYYY-MM-DD
 */

const forDealer = (ctx, type, title, body, link = `/dealer/bookings/${ctx.bookingId}`) => ({
  recipient: ROLES.DEALER,
  type,
  title,
  body,
  link,
});
const forCustomer = (ctx, type, title, body) => ({
  recipient: ROLES.CUSTOMER,
  type,
  title,
  body,
  link: `/bookings/${ctx.bookingId}`,
});

/** A booking was made: a request or an instant booking, for the dealer. */
function created(ctx, status, range) {
  return status === S.CONFIRMED
    ? forDealer(
        ctx,
        E.BOOKING_CONFIRMED,
        'New instant booking',
        `${ctx.customerName} booked the ${ctx.car} for ${range}.`,
      )
    : forDealer(
        ctx,
        E.BOOKING_REQUESTED,
        'New booking request',
        `${ctx.customerName} requested the ${ctx.car} for ${range}.`,
        '/dealer/requests',
      );
}

function cancelled(ctx, actorRole, range) {
  if (actorRole === ACTORS.SYSTEM) {
    return forCustomer(
      ctx,
      E.BOOKING_CANCELLED,
      'Booking cancelled',
      `The ${ctx.car} is no longer listed on AutoLink, so your booking for ${range} was cancelled. Any card payment is refunded.`,
    );
  }
  return actorRole === ACTORS.CUSTOMER
    ? forDealer(
        ctx,
        E.BOOKING_CANCELLED,
        'Booking cancelled',
        `${ctx.customerName} cancelled the ${ctx.car} booking for ${range}.`,
      )
    : forCustomer(
        ctx,
        E.BOOKING_CANCELLED,
        'Booking cancelled by the dealer',
        `${ctx.dealer} cancelled your ${ctx.car} booking for ${range}.`,
      );
}

/**
 * The notification for a booking status change, or null when nobody is told.
 * @param {{ from: string | null, to: string, actorRole: string }} change
 *   from is null when the booking was just created
 * @param {BookingNotificationContext} ctx
 * @returns {NotificationDraft | null}
 */
export function bookingNotification({ from, to, actorRole }, ctx) {
  const range = formatRange(ctx.startDate, ctx.endDate);
  if (from === null) return created(ctx, to, range);
  switch (to) {
    case S.CONFIRMED:
      return forCustomer(
        ctx,
        E.BOOKING_CONFIRMED,
        'Booking confirmed',
        `${ctx.dealer} accepted your request for the ${ctx.car}, ${range}.`,
      );
    case S.DECLINED:
      return forCustomer(
        ctx,
        E.BOOKING_DECLINED,
        'Request declined',
        `${ctx.dealer} declined your request for the ${ctx.car}.`,
      );
    case S.EXPIRED:
      return forCustomer(
        ctx,
        E.BOOKING_EXPIRED,
        'Request expired',
        `Your request for the ${ctx.car} expired without an answer.`,
      );
    case S.ACTIVE:
      return forCustomer(
        ctx,
        E.BOOKING_STARTED,
        'Trip started',
        `Enjoy the ${ctx.car}. Return it by ${formatDate(ctx.endDate)}.`,
      );
    case S.COMPLETED:
      return forCustomer(
        ctx,
        E.BOOKING_COMPLETED,
        'Trip completed',
        `Thanks for renting the ${ctx.car}. You can now leave a review.`,
      );
    case S.CANCELLED:
      return cancelled(ctx, actorRole, range);
    default:
      return null;
  }
}

/**
 * The dealer's reminder that a request expires soon (PRD 5.13: 2 hours left).
 * @param {BookingNotificationContext} ctx
 * @param {number} hoursLeft
 * @returns {NotificationDraft}
 */
export function expiringNotification(ctx, hoursLeft) {
  return forDealer(
    ctx,
    E.BOOKING_EXPIRING,
    'Request expiring soon',
    `${ctx.customerName}'s request for the ${ctx.car} expires in ${hoursLeft} hours. Accept or decline it now.`,
    '/dealer/requests',
  );
}

/**
 * A new review, for the dealer.
 * @param {{ customerName: string, car: string, rating: number }} ctx
 * @returns {NotificationDraft}
 */
export function reviewNotification({ customerName, car, rating }) {
  return {
    recipient: ROLES.DEALER,
    type: E.REVIEW_CREATED,
    title: 'New review',
    body: `${customerName} rated the ${car} ${rating} out of 5.`,
    link: '/dealer/reviews',
  };
}

/**
 * The dealer replied to a review, for the customer.
 * @param {{ bookingId: string, dealer: string, car: string }} ctx
 * @returns {NotificationDraft}
 */
export function reviewReplyNotification({ bookingId, dealer, car }) {
  return {
    recipient: ROLES.CUSTOMER,
    type: E.REVIEW_REPLIED,
    title: 'The dealer replied to your review',
    body: `${dealer} replied to your review of the ${car}.`,
    link: `/bookings/${bookingId}`,
  };
}

/**
 * The dealer's notice that AutoLink removed one of their listings (PRD 3, moderation).
 * @param {{ car: string, cancelledCount: number }} ctx
 * @returns {NotificationDraft}
 */
export function vehicleRemovedNotification({ car, cancelledCount }) {
  const bookings =
    cancelledCount === 0
      ? 'No bookings were affected.'
      : cancelledCount === 1
        ? '1 open booking was cancelled and the customer told.'
        : `${cancelledCount} open bookings were cancelled and the customers told.`;
  return {
    recipient: ROLES.DEALER,
    type: E.VEHICLE_REMOVED,
    title: 'Listing removed',
    body: `AutoLink removed your ${car} listing. ${bookings}`,
    link: '/dealer/fleet',
  };
}
