/**
 * What each side can do with a booking right now, from the shared status machine
 * and time rules (the API checks the same rules; this only shapes the buttons).
 */
import {
  ACTORS,
  BOOKING_STATUSES as S,
  cancellationDeadline,
  findTransition,
  formatDate,
  formatDateTime,
  isCancellationOpen,
  isPickupDayReached,
  isRequestOpen,
  nextStatuses,
} from '@autolink/shared';

/**
 * @typedef {object} BookingAction
 * @property {string} to
 * @property {string} label button text
 * @property {'primary' | 'secondary' | 'danger'} variant
 * @property {boolean} needsReason a required reason (dialog)
 * @property {boolean} needsOdometer an odometer reading (dialog)
 * @property {boolean} confirm ask before doing it (dialog without fields)
 * @property {string | null} blockedReason why it cannot be done yet, shown next to a disabled button
 */

/** Button copy per actor and move. */
const COPY = {
  [ACTORS.DEALER]: {
    [S.CONFIRMED]: { label: 'Accept', variant: 'primary' },
    [S.DECLINED]: { label: 'Decline', variant: 'secondary' },
    [S.ACTIVE]: { label: 'Mark picked up', variant: 'primary' },
    [S.COMPLETED]: { label: 'Mark returned', variant: 'primary' },
    [S.CANCELLED]: { label: 'Cancel booking', variant: 'danger' },
  },
  [ACTORS.CUSTOMER]: {
    [S.CANCELLED]: { label: 'Cancel booking', variant: 'danger' },
  },
};

/** The reason a time rule blocks this move now, or null (PRD 5.8). */
function blockedReason(booking, to, actor, now) {
  if (booking.status === S.PENDING && actor === ACTORS.DEALER) {
    return isRequestOpen(booking.createdAt, now) ? null : 'This request has expired.';
  }
  if (to === S.ACTIVE && !isPickupDayReached(booking.startDate, now)) {
    return `You can mark it picked up from ${formatDate(booking.startDate)}.`;
  }
  const customerCancel = actor === ACTORS.CUSTOMER && to === S.CANCELLED;
  if (customerCancel && booking.status === S.CONFIRMED) {
    return isCancellationOpen(booking.startDate, now)
      ? null
      : `Free cancellation ended on ${formatDateTime(cancellationDeadline(booking.startDate))}. Contact the dealership to change this trip.`;
  }
  return null;
}

/**
 * @param {{ status: string, startDate: string, createdAt: string }} booking
 * @param {'customer' | 'dealer'} actor
 * @param {Date} [now]
 * @returns {BookingAction[]}
 */
export function bookingActions(booking, actor, now = new Date()) {
  return nextStatuses(booking.status, actor).map((to) => {
    const transition = findTransition(booking.status, to, actor);
    const copy = COPY[actor][to];
    const label =
      actor === ACTORS.CUSTOMER && booking.status === S.PENDING ? 'Cancel request' : copy.label;
    return {
      to,
      label,
      variant: copy.variant,
      needsReason: Boolean(transition.requiresReason),
      needsOdometer: Boolean(transition.requiresOdometer),
      // Accepting needs no extra input or confirmation; everything else asks first.
      confirm: to !== S.CONFIRMED,
      blockedReason: blockedReason(booking, to, actor, now),
    };
  });
}
