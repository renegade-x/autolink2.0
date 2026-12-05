/**
 * Notifications that match the seeded booking events and reviews (PRD 5.13),
 * limited to the recent past so inboxes look realistic.
 */
import { formatDate, formatRange } from '@autolink/shared';

const HOUR = 60 * 60 * 1000;
const RECENT_DAYS = 45;
const READ_AFTER_HOURS = 48;

/** Event → [recipient, type, title, body builder, link builder]. */
function describeEvent(event, { booking, vehicle, customerName }) {
  const range = formatRange(booking.start_date, booking.end_date);
  const car = vehicle.label;
  const dealer = vehicle.dealershipName;
  const forDealer = (type, title, body) => [
    'dealer',
    type,
    title,
    body,
    `/dealer/bookings/${booking.id}`,
  ];
  const forCustomer = (type, title, body) => [
    'customer',
    type,
    title,
    body,
    `/bookings/${booking.id}`,
  ];
  const key = `${event.from_status ?? 'new'}>${event.to_status}`;

  switch (key) {
    case 'new>pending':
      return [
        'dealer',
        'booking.requested',
        'New booking request',
        `${customerName} requested the ${car} for ${range}.`,
        '/dealer/requests',
      ];
    case 'new>confirmed':
      return forDealer(
        'booking.confirmed',
        'New instant booking',
        `${customerName} booked the ${car} for ${range}.`,
      );
    case 'pending>confirmed':
      return forCustomer(
        'booking.confirmed',
        'Booking confirmed',
        `${dealer} accepted your request for the ${car}, ${range}.`,
      );
    case 'pending>declined':
      return forCustomer(
        'booking.declined',
        'Request declined',
        `${dealer} declined your request for the ${car}.`,
      );
    case 'pending>expired':
      return forCustomer(
        'booking.expired',
        'Request expired',
        `Your request for the ${car} expired without an answer.`,
      );
    case 'confirmed>active':
      return forCustomer(
        'booking.started',
        'Trip started',
        `Enjoy the ${car}. Return it by ${formatDate(booking.end_date)}.`,
      );
    case 'active>completed':
      return forCustomer(
        'booking.completed',
        'Trip completed',
        `Thanks for renting the ${car}. You can now leave a review.`,
      );
    case 'pending>cancelled':
    case 'confirmed>cancelled':
      return event.actor_role === 'customer'
        ? forDealer(
            'booking.cancelled',
            'Booking cancelled',
            `${customerName} cancelled the ${car} booking for ${range}.`,
          )
        : forCustomer(
            'booking.cancelled',
            'Booking cancelled by the dealer',
            `${dealer} cancelled your ${car} booking for ${range}.`,
          );
    default:
      return null;
  }
}

/**
 * @param {{ rng: ReturnType<import('./random.js').createRandom>, now: Date, bookings: object[], events: object[], reviews: object[], vehicles: object[], customers: object[] }} input
 */
export function buildNotifications({ rng, now, bookings, events, reviews, vehicles, customers }) {
  const since = now.getTime() - RECENT_DAYS * 24 * HOUR;
  const bookingById = new Map(bookings.map((b) => [b.id, b]));
  const vehicleById = new Map(vehicles.map((v) => [v.id, v]));
  const nameById = new Map(customers.map((c) => [c.id, c.full_name]));
  const rows = [];

  const add = (userId, type, title, body, link, createdAt) => {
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
    const described = describeEvent(event, {
      booking,
      vehicle,
      customerName: nameById.get(booking.customer_id),
    });
    if (!described) continue;
    const [recipient, type, title, body, link] = described;
    add(
      recipient === 'dealer' ? vehicle.dealerUserId : booking.customer_id,
      type,
      title,
      body,
      link,
      event.created_at,
    );
  }

  for (const review of reviews) {
    const booking = bookingById.get(review.booking_id);
    const vehicle = vehicleById.get(review.vehicle_id);
    const customerName = nameById.get(review.customer_id);
    add(
      vehicle.dealerUserId,
      'review.created',
      'New review',
      `${customerName} rated the ${vehicle.label} ${review.rating} out of 5.`,
      '/dealer/reviews',
      review.created_at,
    );
    if (review.replied_at) {
      add(
        review.customer_id,
        'review.replied',
        'The dealer replied to your review',
        `${vehicle.dealershipName} replied to your review of the ${vehicle.label}.`,
        `/bookings/${booking.id}`,
        review.replied_at,
      );
    }
  }
  return rows;
}
