/**
 * Booking status machine (PRD 5.8, plus system cancellation for admin removal).
 * Time rules (cancellation window, pickup date) and ownership are checked by the
 * server's booking service; this module answers "is this move allowed for this actor".
 */
import {
  ACTORS,
  BOOKING_STATUSES as S,
  BOOKING_TABS,
  PAYMENT_METHODS,
  PAYMENT_STATUSES as P,
} from './constants.js';

/**
 * @typedef {object} Transition
 * @property {string | null} from null = creating a new booking
 * @property {string} to
 * @property {string} actor
 * @property {boolean} [requiresReason] decline / dealer cancel need a reason
 * @property {boolean} [requiresOdometer] pickup and return record the odometer
 */

/** @type {readonly Transition[]} */
export const TRANSITIONS = Object.freeze(
  [
    { from: null, to: S.PENDING, actor: ACTORS.CUSTOMER },
    { from: null, to: S.CONFIRMED, actor: ACTORS.CUSTOMER },
    { from: S.PENDING, to: S.CONFIRMED, actor: ACTORS.DEALER },
    { from: S.PENDING, to: S.DECLINED, actor: ACTORS.DEALER, requiresReason: true },
    { from: S.PENDING, to: S.CANCELLED, actor: ACTORS.CUSTOMER },
    { from: S.PENDING, to: S.CANCELLED, actor: ACTORS.SYSTEM },
    { from: S.PENDING, to: S.EXPIRED, actor: ACTORS.SYSTEM },
    { from: S.CONFIRMED, to: S.ACTIVE, actor: ACTORS.DEALER, requiresOdometer: true },
    { from: S.CONFIRMED, to: S.CANCELLED, actor: ACTORS.CUSTOMER },
    { from: S.CONFIRMED, to: S.CANCELLED, actor: ACTORS.DEALER, requiresReason: true },
    { from: S.CONFIRMED, to: S.CANCELLED, actor: ACTORS.SYSTEM },
    { from: S.ACTIVE, to: S.COMPLETED, actor: ACTORS.DEALER, requiresOdometer: true },
  ].map((transition) => Object.freeze(transition)),
);

/**
 * The transition for this move by this actor, or undefined if not allowed.
 * @param {string | null} from
 * @param {string} to
 * @param {string} actor
 * @returns {Transition | undefined}
 */
export function findTransition(from, to, actor) {
  return TRANSITIONS.find((t) => t.from === from && t.to === to && t.actor === actor);
}

/**
 * @param {string | null} from current status (null when creating)
 * @param {string} to
 * @param {string} actor customer, dealer, admin or system
 */
export function canTransition(from, to, actor) {
  return findTransition(from, to, actor) !== undefined;
}

/**
 * Statuses this actor may move a booking to from its current status.
 * @param {string} from
 * @param {string} actor
 * @returns {string[]}
 */
export function nextStatuses(from, actor) {
  return TRANSITIONS.filter((t) => t.from === from && t.actor === actor).map((t) => t.to);
}

/** Final statuses: nothing can follow them. */
export const TERMINAL_STATUSES = Object.freeze([S.COMPLETED, S.DECLINED, S.CANCELLED, S.EXPIRED]);

/** @param {string} status */
export function isTerminalStatus(status) {
  return TERMINAL_STATUSES.includes(status);
}

/** My Bookings tab → statuses shown in it (PRD 5.10). */
export const TAB_STATUSES = Object.freeze({
  [BOOKING_TABS.UPCOMING]: Object.freeze([S.PENDING, S.CONFIRMED]),
  [BOOKING_TABS.ACTIVE]: Object.freeze([S.ACTIVE]),
  [BOOKING_TABS.PAST]: Object.freeze([S.COMPLETED]),
  [BOOKING_TABS.CANCELLED]: Object.freeze([S.DECLINED, S.CANCELLED, S.EXPIRED]),
});

/**
 * Which My Bookings tab a status belongs to.
 * @param {string} status
 * @returns {string}
 */
export function tabForStatus(status) {
  const tab = Object.keys(TAB_STATUSES).find((key) => TAB_STATUSES[key].includes(status));
  if (!tab) throw new RangeError(`Unknown booking status "${status}"`);
  return tab;
}

/**
 * The payment's next status when a booking moves to `to` (PRD 5.9), or null when
 * it stays. Card: authorised → paid on confirm; refunded when the booking ends
 * without a trip. Cash: paid at pickup; void when the booking ends without a trip.
 * @param {string} to the booking's new status
 * @param {{ method: string, status: string }} payment
 * @returns {string | null}
 */
export function paymentStatusAfter(to, { method, status }) {
  const card = method === PAYMENT_METHODS.CARD;
  switch (to) {
    case S.CONFIRMED:
      return card && status === P.AUTHORISED ? P.PAID : null;
    case S.ACTIVE:
      return !card && status === P.DUE_AT_PICKUP ? P.PAID : null;
    case S.DECLINED:
    case S.CANCELLED:
    case S.EXPIRED:
      if (card) return [P.AUTHORISED, P.PAID].includes(status) ? P.REFUNDED : null;
      return status === P.DUE_AT_PICKUP ? P.VOID : null;
    default:
      return null;
  }
}
