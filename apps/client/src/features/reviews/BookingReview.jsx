import { ACTORS, formatDate, REVIEW_STATES, reviewDeadline, reviewState } from '@autolink/shared';

import { ReviewForm } from './ReviewForm.jsx';
import { ReviewItem } from './ReviewItem.jsx';

/**
 * The review part of a booking page: the form while the customer can review,
 * the review once written (both sides), a note when the window has closed.
 * Nothing before the trip is completed.
 * @param {{ booking: Record<string, any>, viewer: 'customer' | 'dealer', now?: Date }} props
 */
export function BookingReview({ booking, viewer, now = new Date() }) {
  const state = reviewState(booking, now);
  if (state === REVIEW_STATES.NOT_COMPLETED) return null;
  if (viewer === ACTORS.DEALER && state !== REVIEW_STATES.REVIEWED) return null;

  return (
    <section
      className="flex flex-col gap-4 rounded-md border border-hairline bg-surface-1 p-6"
      aria-labelledby="review-heading"
      data-testid="booking-review"
    >
      <h2 id="review-heading" className="text-h2-sm font-bold">
        {state === REVIEW_STATES.OPEN ? 'Rate your trip' : 'Review'}
      </h2>
      {state === REVIEW_STATES.OPEN && (
        <>
          <p className="text-sm text-fg-muted" data-testid="booking-review-deadline">
            Your review helps other renters and the dealership. You can review until{' '}
            {formatDate(reviewDeadline(booking.completedAt), 'long')}.
          </p>
          <ReviewForm bookingId={booking.id} />
        </>
      )}
      {state === REVIEW_STATES.CLOSED && (
        <p className="text-sm text-fg-muted" data-testid="booking-review-closed">
          Reviews closed on {formatDate(reviewDeadline(booking.completedAt), 'long')}, 30 days after
          the trip.
        </p>
      )}
      {state === REVIEW_STATES.REVIEWED && (
        <ul>
          <ReviewItem review={booking.review} />
        </ul>
      )}
    </section>
  );
}
