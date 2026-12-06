import { addDaysToDate, todayInKarachi } from '@autolink/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../../src/app.js';
import { truncateAllTables } from '../../src/db/migrate.js';
import { closePool } from '../../src/db/pool.js';
import { agentFor, signedInAgent } from '../helpers/api.js';
import {
  connectTestDb,
  insertBooking,
  insertDealership,
  insertOne,
  insertPayment,
  insertVehicle,
  insertVehicleImage,
} from '../helpers/db.js';

const app = createApp();
/** @type {import('pg').Client} */
let db;

const DAY = 24 * 60 * 60 * 1000;
const MINUTE = 60 * 1000;
const ago = (ms) => new Date(Date.now() - ms);
const day = (n) => addDaysToDate(todayInKarachi(), n);

const SCORES = { rating: 4, cleanliness: 5, condition: 4, communication: 3, value: 4 };

/** A signed-in dealer with a dealership and a live car, and a signed-in customer. */
async function parties() {
  const dealer = await signedInAgent(app, db, { role: 'dealer' });
  const dealership = await insertDealership(db, {
    user_id: dealer.user.id,
    business_name: 'Prestige Rentals',
  });
  const car = await liveCar(dealership, { make: 'Honda', model: 'Civic', year: 2023 });
  const customer = await signedInAgent(app, db, { role: 'customer', full_name: 'Ayesha Malik' });
  return { dealer, dealership, car, customer };
}

async function liveCar(dealership, columns = {}) {
  const car = await insertVehicle(db, { dealership_id: dealership.id, ...columns });
  await insertVehicleImage(db, car.id);
  return car;
}

/**
 * A booking of `car` for `customerId`. Completed bookings get odometers and a
 * "completed" status event `completedAgo` ms ago.
 */
async function trip(
  car,
  customerId,
  { status = 'completed', completedAgo = DAY, start = day(-5) } = {},
) {
  const done = status === 'completed';
  const booking = await insertBooking(db, car, {
    customer_id: customerId,
    status,
    start_date: start,
    end_date: addDaysToDate(start, 2),
    ...(done && { start_odometer: 40000, end_odometer: 40500, extra_km_charge: 0 }),
    ...(status === 'active' && { start_odometer: 40000 }),
    ...(status === 'cancelled' && { cancelled_by: 'customer' }),
    ...(status === 'declined' && { decline_reason: 'The car is in for service.' }),
  });
  await insertPayment(db, booking);
  if (done) {
    await insertOne(db, 'booking_events', {
      booking_id: booking.id,
      from_status: 'active',
      to_status: 'completed',
      actor_role: 'system',
      created_at: ago(completedAgo),
    });
  }
  return booking;
}

const review = (agent, booking, body = SCORES) =>
  agent.post(`/api/bookings/${booking.id}/review`).send(body);

const notificationsOf = async (userId) =>
  (await db.query('SELECT type, title, body, link FROM notifications WHERE user_id = $1', [userId]))
    .rows;

beforeAll(async () => {
  db = await connectTestDb();
});
beforeEach(async () => {
  await truncateAllTables(db);
});
afterAll(async () => {
  await db.end();
  await closePool();
});

describe('POST /api/bookings/:id/review', () => {
  it('saves the review and tells the dealer', async () => {
    const p = await parties();
    const booking = await trip(p.car, p.customer.user.id);
    const res = await review(p.customer.agent, booking, {
      ...SCORES,
      comment: 'Clean car.',
    }).expect(201);

    expect(res.body.review).toMatchObject({
      ...SCORES,
      comment: 'Clean car.',
      dealerReply: null,
      bookingId: booking.id,
      reviewerName: 'Ayesha M.',
      vehicle: { id: p.car.id, make: 'Honda', model: 'Civic' },
    });
    expect(res.body.review.customerFullName).toBeUndefined();
    expect(await notificationsOf(p.dealer.user.id)).toEqual([
      {
        type: 'review.created',
        title: 'New review',
        body: 'Ayesha Malik rated the 2023 Honda Civic 4 out of 5.',
        link: '/dealer/reviews',
      },
    ]);
  });

  it.each(['pending', 'confirmed', 'active', 'cancelled', 'declined'])(
    'refuses a %s booking (409)',
    async (status) => {
      const p = await parties();
      const booking = await trip(p.car, p.customer.user.id, { status, start: day(5) });
      const res = await review(p.customer.agent, booking).expect(409);
      expect(res.body.code).toBe('REVIEW_NOT_ALLOWED');
    },
  );

  it('refuses a second review of the same trip (409)', async () => {
    const p = await parties();
    const booking = await trip(p.car, p.customer.user.id);
    await review(p.customer.agent, booking).expect(201);
    const res = await review(p.customer.agent, booking).expect(409);
    expect(res.body).toMatchObject({
      code: 'DUPLICATE',
      error: 'You have already reviewed this trip.',
    });
  });

  it('keeps one review when two arrive at once', async () => {
    const p = await parties();
    const booking = await trip(p.car, p.customer.user.id);
    const results = await Promise.all([
      review(p.customer.agent, booking),
      review(p.customer.agent, booking),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const { rows } = await db.query('SELECT count(*)::int AS n FROM reviews');
    expect(rows[0].n).toBe(1);
  });

  it('is open 29 days after completion and closed after 30', async () => {
    const p = await parties();
    const recent = await trip(p.car, p.customer.user.id, { completedAgo: 29 * DAY });
    const old = await trip(p.car, p.customer.user.id, {
      completedAgo: 30 * DAY + MINUTE,
      start: day(-40),
    });
    await review(p.customer.agent, recent).expect(201);
    const res = await review(p.customer.agent, old).expect(409);
    expect(res.body).toMatchObject({
      code: 'REVIEW_WINDOW_CLOSED',
      error: 'Reviews close 30 days after the trip ends.',
    });
  });

  it('only lets the trip customer review', async () => {
    const p = await parties();
    const booking = await trip(p.car, p.customer.user.id);
    const stranger = await signedInAgent(app, db, { role: 'customer' });
    await review(stranger.agent, booking).expect(403);
    await review(p.dealer.agent, booking).expect(403);
    await review(agentFor(app), booking).expect(401);
  });

  it('answers 404 for unknown and malformed ids', async () => {
    const p = await parties();
    await review(p.customer.agent, { id: '00000000-0000-4000-8000-000000000000' }).expect(404);
    await review(p.customer.agent, { id: 'not-a-uuid' }).expect(404);
  });

  it.each([
    ['rating', 0],
    ['rating', 6],
    ['value', 4.5],
    ['cleanliness', undefined],
    ['comment', 'x'.repeat(501)],
  ])('refuses %s = %s (422)', async (field, value) => {
    const p = await parties();
    const booking = await trip(p.car, p.customer.user.id);
    const res = await review(p.customer.agent, booking, { ...SCORES, [field]: value }).expect(422);
    expect(res.body.details.map((d) => d.path)).toContain(field);
  });

  it('shows the review and completion time on the booking', async () => {
    const p = await parties();
    const booking = await trip(p.car, p.customer.user.id);
    const before = await p.customer.agent.get(`/api/bookings/${booking.id}`).expect(200);
    expect(before.body.booking.review).toBeNull();
    expect(before.body.booking.completedAt).toBeTruthy();

    await review(p.customer.agent, booking).expect(201);
    const after = await p.dealer.agent.get(`/api/bookings/${booking.id}`).expect(200);
    expect(after.body.booking.review).toMatchObject({ rating: 4, bookingId: booking.id });
  });
});

describe('POST /api/reviews/:id/reply', () => {
  async function reviewed() {
    const p = await parties();
    const booking = await trip(p.car, p.customer.user.id);
    const res = await review(p.customer.agent, booking).expect(201);
    return { ...p, booking, reviewId: res.body.review.id };
  }

  const reply = (agent, id, text) => agent.post(`/api/reviews/${id}/reply`).send({ reply: text });

  it('lets the owning dealer reply, and edit, telling the customer once', async () => {
    const p = await reviewed();
    const first = await reply(p.dealer.agent, p.reviewId, 'Thank you!').expect(200);
    expect(first.body.review).toMatchObject({ dealerReply: 'Thank you!' });
    expect(first.body.review.repliedAt).toBeTruthy();

    const edited = await reply(p.dealer.agent, p.reviewId, 'Thank you, Ayesha!').expect(200);
    expect(edited.body.review.dealerReply).toBe('Thank you, Ayesha!');

    expect(await notificationsOf(p.customer.user.id)).toEqual([
      {
        type: 'review.replied',
        title: 'The dealer replied to your review',
        body: 'Prestige Rentals replied to your review of the 2023 Honda Civic.',
        link: `/bookings/${p.booking.id}`,
      },
    ]);
  });

  it('refuses other dealers, customers and guests', async () => {
    const p = await reviewed();
    const other = await signedInAgent(app, db, { role: 'dealer' });
    await insertDealership(db, { user_id: other.user.id });
    await reply(other.agent, p.reviewId, 'Not mine').expect(403);
    await reply(p.customer.agent, p.reviewId, 'Me too').expect(403);
    await reply(agentFor(app), p.reviewId, 'Hello').expect(401);
  });

  it('checks the reply text (422) and the id (404)', async () => {
    const p = await reviewed();
    await reply(p.dealer.agent, p.reviewId, '   ').expect(422);
    await reply(p.dealer.agent, p.reviewId, 'x'.repeat(501)).expect(422);
    await reply(p.dealer.agent, '00000000-0000-4000-8000-000000000000', 'Hi').expect(404);
  });
});

/** Inserts a review row directly, `daysAgo` old. */
async function seedReview(car, customerId, scores, daysAgo) {
  const booking = await trip(car, customerId, { start: day(-10 - daysAgo) });
  return insertOne(db, 'reviews', {
    booking_id: booking.id,
    vehicle_id: car.id,
    dealership_id: car.dealership_id,
    customer_id: customerId,
    rating: scores.rating,
    cleanliness: scores.cleanliness ?? scores.rating,
    condition: scores.condition ?? scores.rating,
    communication: scores.communication ?? scores.rating,
    value: scores.value ?? scores.rating,
    created_at: ago(daysAgo * DAY),
  });
}

describe('review lists', () => {
  it('lists a car’s reviews newest first, in pages, without private details', async () => {
    const p = await parties();
    const id = p.customer.user.id;
    await seedReview(p.car, id, { rating: 5 }, 3);
    await seedReview(p.car, id, { rating: 3 }, 1);
    await seedReview(p.car, id, { rating: 4 }, 2);

    const res = await agentFor(app).get(`/api/vehicles/${p.car.id}/reviews?pageSize=2`).expect(200);
    expect(res.body).toMatchObject({ page: 1, pageSize: 2, total: 3 });
    expect(res.body.items.map((r) => r.rating)).toEqual([3, 4]);
    expect(res.body.items[0].reviewerName).toBe('Ayesha M.');
    expect(res.body.items[0].bookingId).toBeUndefined();
    expect(res.body.items[0].customerFullName).toBeUndefined();

    const page2 = await agentFor(app).get(`/api/vehicles/${p.car.id}/reviews?pageSize=2&page=2`);
    expect(page2.body.items.map((r) => r.rating)).toEqual([5]);
  });

  it('hides reviews of a car that is not live (404)', async () => {
    const p = await parties();
    await db.query("UPDATE vehicles SET status = 'paused' WHERE id = $1", [p.car.id]);
    await agentFor(app).get(`/api/vehicles/${p.car.id}/reviews`).expect(404);
  });

  it('sums up a dealership across its cars', async () => {
    const p = await parties();
    const second = await liveCar(p.dealership);
    const id = p.customer.user.id;
    await seedReview(p.car, id, { rating: 5, cleanliness: 4 }, 3);
    await seedReview(second, id, { rating: 4, value: 2 }, 2);
    await seedReview(second, id, { rating: 3 }, 1);

    const res = await agentFor(app).get(`/api/dealerships/${p.dealership.id}/reviews`).expect(200);
    expect(res.body.total).toBe(3);
    expect(res.body.summary).toEqual({
      reviewCount: 3,
      avgRating: 4,
      breakdown: { cleanliness: 3.67, condition: 4, communication: 4, value: 3.33 },
      stars: { 5: 1, 4: 1, 3: 1, 2: 0, 1: 0 },
    });
  });

  it('gives a dealership without reviews an empty summary', async () => {
    const p = await parties();
    const res = await agentFor(app).get(`/api/dealerships/${p.dealership.id}/reviews`).expect(200);
    expect(res.body).toMatchObject({ items: [], total: 0, summary: null });
  });

  it('filters the dealer’s reviews by car and score, and shows only their own', async () => {
    const p = await parties();
    const second = await liveCar(p.dealership);
    const other = await liveCar(await insertDealership(db));
    const id = p.customer.user.id;
    await seedReview(p.car, id, { rating: 5 }, 3);
    await seedReview(second, id, { rating: 5 }, 2);
    await seedReview(second, id, { rating: 2 }, 1);
    await seedReview(other, id, { rating: 5 }, 1);

    const all = await p.dealer.agent.get('/api/dealer/reviews').expect(200);
    expect(all.body.total).toBe(3);
    expect(all.body.items[0].bookingId).toBeTruthy();
    expect(all.body.summary.reviewCount).toBe(3);

    const byCar = await p.dealer.agent.get(`/api/dealer/reviews?vehicleId=${second.id}`);
    expect(byCar.body.total).toBe(2);
    const fives = await p.dealer.agent.get(`/api/dealer/reviews?rating=5&vehicleId=${second.id}`);
    expect(fives.body.items.map((r) => r.vehicle.id)).toEqual([second.id]);
    expect(fives.body.summary.reviewCount).toBe(3);

    const otherCar = await p.dealer.agent.get(`/api/dealer/reviews?vehicleId=${other.id}`);
    expect(otherCar.body.total).toBe(0);
    await p.dealer.agent.get('/api/dealer/reviews?rating=6').expect(422);
    await p.customer.agent.get('/api/dealer/reviews').expect(403);
  });
});

describe('public dealership page data', () => {
  /** A request (or instant booking) made `createdDaysAgo`, answered after `answeredMinutes`. */
  let slot = 0;
  async function request(car, { createdDaysAgo, answeredMinutes = null, status, instant = false }) {
    const createdAt = ago(createdDaysAgo * DAY);
    slot += 3; // separate dates, so holding bookings never overlap
    const booking = await insertBooking(db, car, {
      status,
      start_date: day(20 + slot),
      end_date: day(21 + slot),
      created_at: createdAt,
      responded_at:
        answeredMinutes === null ? null : new Date(createdAt.getTime() + answeredMinutes * MINUTE),
      ...(status === 'cancelled' && { cancelled_by: 'customer' }),
      ...(status === 'declined' && { decline_reason: 'The car is in for service.' }),
    });
    await insertOne(db, 'booking_events', {
      booking_id: booking.id,
      from_status: null,
      to_status: instant ? 'confirmed' : 'pending',
      actor_role: 'customer',
      actor_id: booking.customer_id,
      created_at: createdAt,
    });
    return booking;
  }

  it('works out response rate and average response time (PRD glossary)', async () => {
    const p = await parties();
    // Answered after 30, 60 and 90 minutes (one declined), one left to expire: 3 of 4 = 75%.
    await request(p.car, { createdDaysAgo: 5, answeredMinutes: 30, status: 'confirmed' });
    await request(p.car, { createdDaysAgo: 6, answeredMinutes: 60, status: 'confirmed' });
    await request(p.car, { createdDaysAgo: 7, answeredMinutes: 90, status: 'declined' });
    await request(p.car, { createdDaysAgo: 8, status: 'expired' });
    // Not counted: still waiting, instant, and older than 90 days.
    await request(p.car, { createdDaysAgo: 0, status: 'pending' });
    await request(p.car, { createdDaysAgo: 3, status: 'confirmed', instant: true });
    await request(p.car, { createdDaysAgo: 100, status: 'expired' });
    await trip(p.car, p.customer.user.id);

    const res = await agentFor(app).get(`/api/dealerships/${p.dealership.id}`).expect(200);
    expect(res.body.dealership.stats).toMatchObject({
      tripsCompleted: 1,
      responseRatePct: 75,
      avgResponseMinutes: 60,
      reviewCount: 0,
      avgRating: null,
    });
  });

  it('lists the live fleet only', async () => {
    const p = await parties();
    await liveCar(p.dealership, { status: 'paused' });
    const res = await agentFor(app).get(`/api/dealerships/${p.dealership.id}/vehicles`).expect(200);
    expect(res.body.items.map((c) => c.id)).toEqual([p.car.id]);
    expect(res.body.items[0].dealership.businessName).toBe('Prestige Rentals');
  });

  it('answers 404 for a dealership that does not exist', async () => {
    const missing = '00000000-0000-4000-8000-000000000000';
    await agentFor(app).get(`/api/dealerships/${missing}/vehicles`).expect(404);
    await agentFor(app).get(`/api/dealerships/${missing}/reviews`).expect(404);
  });
});
