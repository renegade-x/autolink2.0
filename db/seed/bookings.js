/**
 * Booking history for the demo: months of completed trips per car, plus current
 * and upcoming bookings so every status, tab and dashboard area has data.
 * Prices come from the shared quote() so they match what the app would compute.
 */
import { addDaysToDate, extraKmCharge, quote, startOfBusinessDay } from '@autolink/shared';

import { DEALER_REPLIES, DECLINE_REASONS, REVIEW_COMMENTS } from './data.js';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const CARD_ENDINGS = ['4242', '1881', '0005', '4444'];

/** An instant at `hour` (may be negative or > 24) on a Karachi business date. */
const atDay = (date, hour) => new Date(startOfBusinessDay(date).getTime() + hour * HOUR);
const plus = (instant, ms) => new Date(instant.getTime() + ms);

function createContext(rng, now) {
  const out = { bookings: [], events: [], payments: [], reviews: [], blocks: [] };
  const references = new Set();
  const uniqueReference = () => {
    let reference;
    do reference = `AL-${rng.code(6)}`;
    while (references.has(reference));
    references.add(reference);
    return reference;
  };
  return { rng, now, out, uniqueReference };
}

function chooseTripOptions(rng, vehicle) {
  const withDriver =
    vehicle.driverOption === 'driver' || (vehicle.driverOption === 'both' && rng.chance(0.35));
  return { withDriver, method: rng.chance(0.6) ? 'card' : 'cash' };
}

/** Creates the booking row and its opening event (request or instant). */
function open(ctx, { vehicle, customer, start, end, createdAt, forceRequest = false }) {
  const { rng, out } = ctx;
  const { withDriver, method } = chooseTripOptions(rng, vehicle);
  const q = quote({ vehicle, from: start, to: end, withDriver });
  const instant = vehicle.instantBook && !forceRequest;
  const booking = {
    id: rng.uuid(),
    reference: ctx.uniqueReference(),
    vehicle_id: vehicle.id,
    customer_id: customer.id,
    dealership_id: vehicle.dealershipId,
    start_date: start,
    end_date: end,
    days: q.days,
    with_driver: withDriver,
    status: instant ? 'confirmed' : 'pending',
    payment_method: method,
    daily_rate: q.dailyRate,
    driver_fee_per_day: q.driverFeePerDay,
    discount_pct: q.discountPct,
    car_subtotal: q.carSubtotal,
    discount_amount: q.discountAmount,
    driver_total: q.driverTotal,
    total: q.total,
    deposit_amount: q.depositAmount,
    km_per_day: q.kmPerDay,
    extra_km_fee: q.extraKmFee,
    start_odometer: null,
    end_odometer: null,
    extra_km_charge: null,
    decline_reason: null,
    cancel_reason: null,
    cancelled_by: null,
    idempotency_key: rng.uuid(),
    created_at: createdAt,
    updated_at: createdAt,
    responded_at: null,
  };
  out.bookings.push(booking);
  const ref = { booking, vehicle, instant };
  addEvent(ctx, ref, null, booking.status, 'customer', createdAt);
  return ref;
}

function addEvent(ctx, { booking, vehicle }, from, to, actor, at, note = null) {
  const actorId = { customer: booking.customer_id, dealer: vehicle.dealerUserId, system: null }[
    actor
  ];
  ctx.out.events.push({
    id: ctx.rng.uuid(),
    booking_id: booking.id,
    from_status: from,
    to_status: to,
    actor_id: actorId,
    actor_role: actor,
    note,
    created_at: at,
  });
  booking.status = to;
  booking.updated_at = at;
}

function accept(ctx, ref, at) {
  if (ref.instant) return;
  addEvent(ctx, ref, 'pending', 'confirmed', 'dealer', at);
  ref.booking.responded_at = at;
}

function addPayment(ctx, { booking }, status, updatedAt) {
  const card = booking.payment_method === 'card';
  ctx.out.payments.push({
    id: ctx.rng.uuid(),
    booking_id: booking.id,
    method: booking.payment_method,
    amount: booking.total,
    status,
    card_last4: card ? ctx.rng.pick(CARD_ENDINGS) : null,
    reference: `PAY-${ctx.rng.code(10)}`,
    created_at: booking.created_at,
    updated_at: updatedAt,
  });
}

/** Payment status after a booking ends without a trip. */
const unpaidStatus = (ref) => (ref.booking.payment_method === 'card' ? 'refunded' : 'void');

function pickUp(ctx, ref, at) {
  ref.booking.start_odometer = ctx.rng.int(15_000, 90_000);
  addEvent(ctx, ref, 'confirmed', 'active', 'dealer', at);
}

function maybeReview(ctx, ref, customer) {
  const { rng, out } = ctx;
  if (!rng.chance(0.6)) return;
  const rating = rng.pick([5, 5, 5, 4, 4, 4, 3]);
  const aspect = () => Math.min(5, Math.max(1, rating + rng.pick([-1, 0, 0, 0, 1])));
  const createdAt = atDay(addDaysToDate(ref.booking.end_date, 1), 12);
  const replied = rng.chance(0.5);
  out.reviews.push({
    id: rng.uuid(),
    booking_id: ref.booking.id,
    vehicle_id: ref.vehicle.id,
    dealership_id: ref.vehicle.dealershipId,
    customer_id: customer.id,
    rating,
    cleanliness: aspect(),
    condition: aspect(),
    communication: aspect(),
    value: aspect(),
    comment: rng.chance(0.85) ? rng.pick(REVIEW_COMMENTS[rating]) : null,
    dealer_reply: replied ? rng.pick(DEALER_REPLIES[rating]) : null,
    replied_at: replied ? plus(createdAt, 26 * HOUR) : null,
    created_at: createdAt,
    updated_at: replied ? plus(createdAt, 26 * HOUR) : createdAt,
  });
}

function completedTrip(ctx, vehicle, customer, start, end) {
  const { rng } = ctx;
  const createdAt = atDay(addDaysToDate(start, -rng.int(2, 12)), 10 + rng.int(0, 10));
  const ref = open(ctx, { vehicle, customer, start, end, createdAt });
  accept(ctx, ref, plus(createdAt, rng.int(15, 240) * MINUTE));
  pickUp(ctx, ref, atDay(start, 10));

  const { booking } = ref;
  const driven = Math.round(booking.km_per_day * booking.days * (0.5 + rng.next() * 0.75));
  booking.end_odometer = booking.start_odometer + driven;
  booking.extra_km_charge = extraKmCharge({
    startOdometer: booking.start_odometer,
    endOdometer: booking.end_odometer,
    kmPerDay: booking.km_per_day,
    days: booking.days,
    extraKmFee: booking.extra_km_fee,
  });
  addEvent(ctx, ref, 'active', 'completed', 'dealer', atDay(end, 18));
  addPayment(ctx, ref, 'paid', atDay(start, 10));
  maybeReview(ctx, ref, customer);
}

/** Back-to-back past trips from about 110 days ago until 3 days ago. */
function addPastTrips(ctx, vehicle, customers, today, index) {
  const { rng } = ctx;
  const lastEnd = addDaysToDate(today, -3);
  let start = addDaysToDate(today, -110 + (index % 9));
  for (;;) {
    const end = addDaysToDate(start, rng.int(2, 6) - 1);
    if (end > lastEnd) return;
    completedTrip(ctx, vehicle, rng.pick(customers), start, end);
    start = addDaysToDate(end, rng.int(4, 14));
  }
}

const SCENARIOS = [
  // On trip now (some return today).
  (ctx, v, c, today, i) => {
    const start = addDaysToDate(today, i % 10 === 0 ? -2 : -1);
    const end = i % 10 === 0 ? today : addDaysToDate(today, 2);
    // Requested 4 days before pickup at 10:00, answered by noon.
    const ref = open(ctx, { vehicle: v, customer: c, start, end, createdAt: atDay(start, -86) });
    accept(ctx, ref, atDay(start, -84));
    pickUp(ctx, ref, atDay(start, 10));
    addPayment(ctx, ref, 'paid', atDay(start, 10));
  },
  // Confirmed and upcoming (some pick up today).
  (ctx, v, c, today, i) => {
    const start = i % 10 === 1 ? today : addDaysToDate(today, 3);
    const created = plus(ctx.now, -50 * HOUR);
    const ref = open(ctx, {
      vehicle: v,
      customer: c,
      start,
      end: addDaysToDate(start, 2),
      createdAt: created,
    });
    accept(ctx, ref, plus(created, 70 * MINUTE));
    addPayment(
      ctx,
      ref,
      ref.booking.payment_method === 'card' ? 'paid' : 'due_at_pickup',
      plus(created, 70 * MINUTE),
    );
  },
  // Waiting for the dealer (instant-book cars are confirmed straight away).
  (ctx, v, c, today) => {
    const created = plus(ctx.now, -ctx.rng.int(1, 20) * HOUR);
    const start = addDaysToDate(today, 6);
    const ref = open(ctx, {
      vehicle: v,
      customer: c,
      start,
      end: addDaysToDate(start, 2),
      createdAt: created,
    });
    const paid =
      ref.booking.payment_method === 'card'
        ? ref.instant
          ? 'paid'
          : 'authorised'
        : 'due_at_pickup';
    addPayment(ctx, ref, paid, created);
  },
  // Cancelled by the customer in time, and a request that expired unanswered.
  (ctx, v, c, today) => {
    const created = plus(ctx.now, -72 * HOUR);
    const start = addDaysToDate(today, 4);
    const ref = open(ctx, {
      vehicle: v,
      customer: c,
      start,
      end: addDaysToDate(start, 2),
      createdAt: created,
    });
    accept(ctx, ref, plus(created, 2 * HOUR));
    const cancelledAt = plus(ctx.now, -24 * HOUR);
    addEvent(ctx, ref, 'confirmed', 'cancelled', 'customer', cancelledAt);
    ref.booking.cancelled_by = 'customer';
    addPayment(ctx, ref, unpaidStatus(ref), cancelledAt);

    const asked = plus(ctx.now, -50 * HOUR);
    const late = addDaysToDate(today, 10);
    const expired = open(ctx, {
      vehicle: v,
      customer: ctx.rng.pick(ctx.customers),
      start: late,
      end: addDaysToDate(late, 2),
      createdAt: asked,
      forceRequest: true,
    });
    addEvent(
      ctx,
      expired,
      'pending',
      'expired',
      'system',
      plus(asked, 24 * HOUR),
      'No answer within 24 hours.',
    );
    addPayment(ctx, expired, unpaidStatus(expired), plus(asked, 24 * HOUR));
  },
  // Declined by the dealer, or cancelled by the dealer for an instant booking.
  (ctx, v, c, today) => {
    const created = plus(ctx.now, -26 * HOUR);
    const start = addDaysToDate(today, 5);
    const ref = open(ctx, {
      vehicle: v,
      customer: c,
      start,
      end: addDaysToDate(start, 2),
      createdAt: created,
    });
    const at = plus(created, 3 * HOUR);
    if (ref.instant) {
      const reason = 'The car needs unscheduled maintenance this week.';
      addEvent(ctx, ref, 'confirmed', 'cancelled', 'dealer', at, reason);
      Object.assign(ref.booking, { cancelled_by: 'dealer', cancel_reason: reason });
    } else {
      const reason = ctx.rng.pick(DECLINE_REASONS);
      addEvent(ctx, ref, 'pending', 'declined', 'dealer', at, reason);
      Object.assign(ref.booking, { decline_reason: reason, responded_at: at });
    }
    addPayment(ctx, ref, unpaidStatus(ref), at);

    const later = addDaysToDate(today, 14);
    const booked = plus(ctx.now, -30 * HOUR);
    const next = open(ctx, {
      vehicle: v,
      customer: ctx.rng.pick(ctx.customers),
      start: later,
      end: addDaysToDate(later, 3),
      createdAt: booked,
    });
    accept(ctx, next, plus(booked, HOUR));
    addPayment(
      ctx,
      next,
      next.booking.payment_method === 'card' ? 'paid' : 'due_at_pickup',
      plus(booked, HOUR),
    );
  },
];

/**
 * @param {{ rng: ReturnType<import('./random.js').createRandom>, now: Date, today: string, vehicles: object[], customers: { id: string }[] }} input
 */
export function buildBookings({ rng, now, today, vehicles, customers }) {
  const ctx = { ...createContext(rng, now), customers };
  vehicles
    .filter((v) => v.status !== 'draft')
    .forEach((vehicle, index) => {
      addPastTrips(ctx, vehicle, customers, today, index);
      if (vehicle.status !== 'active') return;
      SCENARIOS[index % SCENARIOS.length](ctx, vehicle, rng.pick(customers), today, index);
      if (index % 7 === 3) {
        ctx.out.blocks.push({
          id: rng.uuid(),
          vehicle_id: vehicle.id,
          start_date: addDaysToDate(today, 20),
          end_date: addDaysToDate(today, 23),
          reason: 'Scheduled service',
          created_at: plus(now, -5 * 24 * HOUR),
        });
      }
    });
  return ctx.out;
}
