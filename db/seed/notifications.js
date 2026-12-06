/**
 * Notifications that match the seeded booking events and reviews (PRD 5.13),
 * limited to the recent past so inboxes look realistic.
 */
import {
  bookingNotification,
  reviewNotification,
  reviewReplyNotification,
  ROLES,
} from '@autolink/shared';

const HOUR = 60 * 60 * 1000;
const RECENT_DAYS = 45;
const READ_AFTER_HOURS = 48;

/**
 * @param {{ rng: ReturnType<import('./random.js').createRandom>, now: Date, bookings: object[], events: object[], reviews: object[], vehicles: object[], customers: object[] }} input
 */
export function buildNotifications({ rng, now, bookings, events, reviews, vehicles, customers }) {
  const since = now.getTime() - RECENT_DAYS * 24 * HOUR;
  const bookingById = new Map(bookings.map((b) => [b.id, b]));
  const vehicleById = new Map(vehicles.map((v) => [v.id, v]));
  const nameById = new Map(customers.map((c) => [c.id, c.full_name]));
  const rows = [];

  const add = (userId, { type, title, body, link }, createdAt) => {
    if (createdAt.getTime() < since || createdAt > now) return;
    const old = now.getTime() - createdAt.getTime() > READ_AFTER_HOURS * HOUR;
    rows.push({
      id: rng.uuid(),
      user_id: userId,
      type,
      title,
      body,
      link,
      read_at: old ? new Date(createdAt.getTime() + HOUR) : null,
      created_at: createdAt,
    });
  };

  for (const event of events) {
    const booking = bookingById.get(event.booking_id);
    const vehicle = vehicleById.get(booking.vehicle_id);
    const draft = bookingNotification(
      { from: event.from_status, to: event.to_status, actorRole: event.actor_role },
      {
        bookingId: booking.id,
        car: vehicle.label,
        dealer: vehicle.dealershipName,
        customerName: nameById.get(booking.customer_id),
        startDate: booking.start_date,
        endDate: booking.end_date,
      },
    );
    if (!draft) continue;
    add(
      draft.recipient === ROLES.DEALER ? vehicle.dealerUserId : booking.customer_id,
      draft,
      event.created_at,
    );
  }

  for (const review of reviews) {
    const booking = bookingById.get(review.booking_id);
    const vehicle = vehicleById.get(review.vehicle_id);
    const customerName = nameById.get(review.customer_id);
    add(
      vehicle.dealerUserId,
      reviewNotification({ customerName, car: vehicle.label, rating: review.rating }),
      review.created_at,
    );
    if (review.replied_at) {
      add(
        review.customer_id,
        reviewReplyNotification({
          bookingId: booking.id,
          dealer: vehicle.dealershipName,
          car: vehicle.label,
        }),
        review.replied_at,
      );
    }
  }
  return rows;
}
