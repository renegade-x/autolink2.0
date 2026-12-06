import { randomUUID } from 'node:crypto';

import { addDaysToDate, todayInKarachi } from '@autolink/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../../src/app.js';
import { truncateAllTables } from '../../src/db/migrate.js';
import { closePool } from '../../src/db/pool.js';
import { events } from '../../src/lib/events.js';
import { agentFor, insertUserWithPassword, signedInAgent, TEST_PASSWORD } from '../helpers/api.js';
import {
  connectTestDb,
  insertBooking,
  insertDealership,
  insertOne,
  insertVehicle,
} from '../helpers/db.js';

const app = createApp();
/** @type {import('pg').Client} */
let db;

const day = (n) => addDaysToDate(todayInKarachi(), n);
const FROM = day(10);
const TO = day(12);
/** A Luhn-valid test number. */
const CARD = { number: '4242424242424242', expiry: '12/30', cvc: '123', nameOnCard: 'Ayesha Khan' };

const trip = (vehicle, overrides = {}) => ({
  vehicleId: vehicle.id,
  from: FROM,
  to: TO,
  withDriver: false,
  paymentMethod: 'cash',
  ...overrides,
});

const customer = () => signedInAgent(app, db, { role: 'customer' });

/** POST /api/bookings with a fresh (or given) idempotency key. */
const post = (agent, body, key = randomUUID()) =>
  agent.post('/api/bookings').set('Idempotency-Key', key).send(body);

const count = async (table) =>
  (await db.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n;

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

describe('POST /api/bookings: creation', () => {
  it('creates a pending request with an authorised card payment and a snapshot', async () => {
    const car = await insertVehicle(db, { weekly_discount_pct: 10 });
    const { agent, user } = await customer();
    const res = await post(agent, trip(car, { paymentMethod: 'card', card: CARD })).expect(201);

    const { booking } = res.body;
    expect(booking).toMatchObject({
      status: 'pending',
      startDate: FROM,
      endDate: TO,
      paymentMethod: 'card',
      price: { days: 3, dailyRate: 10000, total: 30000, depositAmount: 50000, kmIncluded: 600 },
      payment: { method: 'card', status: 'authorised', amount: 30000, cardLast4: '4242' },
      vehicle: { id: car.id, make: 'Toyota', model: 'Corolla' },
      dealership: { businessName: 'Test Rentals' },
    });
    expect(booking.reference).toMatch(/^AL-[A-Z0-9]{6}$/);
    expect(booking.payment.reference).toMatch(/^PAY-[A-Z0-9]{10}$/);
    expect(JSON.stringify(booking)).not.toContain('4242424242424242');

    const { rows } = await db.query('SELECT * FROM booking_events');
    expect(rows).toMatchObject([
      { from_status: null, to_status: 'pending', actor_id: user.id, actor_role: 'customer' },
    ]);
  });

  it('instant book creates a confirmed booking with the card paid', async () => {
    const car = await insertVehicle(db, { instant_book: true });
    const { agent } = await customer();
    const res = await post(agent, trip(car, { paymentMethod: 'card', card: CARD })).expect(201);
    expect(res.body.booking).toMatchObject({
      status: 'confirmed',
      payment: { status: 'paid' },
    });
  });

  it('cash is due at pickup, instant or not', async () => {
    const car = await insertVehicle(db, { instant_book: true });
    const { agent } = await customer();
    const res = await post(agent, trip(car)).expect(201);
    expect(res.body.booking).toMatchObject({
      status: 'confirmed',
      payment: { method: 'cash', status: 'due_at_pickup', cardLast4: null },
    });
  });

  it('snapshots the driver fee and weekly discount', async () => {
    const car = await insertVehicle(db, {
      driver_option: 'both',
      driver_fee_per_day: 3000,
      weekly_discount_pct: 10,
    });
    const { agent } = await customer();
    const body = trip(car, { from: day(5), to: day(11), withDriver: true });
    const res = await post(agent, body).expect(201);
    expect(res.body.booking.price).toMatchObject({
      days: 7,
      carSubtotal: 70000,
      discountPct: 10,
      discountAmount: 7000,
      driverTotal: 21000,
      total: 84000,
    });
  });

  it.each([
    ['confirmed', 'booking.confirmed', true],
    ['pending', 'booking.requested', false],
  ])('emits the %s event', async (_status, eventName, instantBook) => {
    const seen = [];
    events.onInTx(eventName, (payload) => seen.push(payload));
    const car = await insertVehicle(db, { instant_book: instantBook });
    const { agent } = await customer();
    const res = await post(agent, trip(car)).expect(201);
    expect(seen.at(-1)).toMatchObject({ bookingId: res.body.booking.id, vehicleId: car.id });
  });
});

describe('POST /api/bookings: rules', () => {
  it('rejects past dates with 422', async () => {
    const car = await insertVehicle(db);
    const { agent } = await customer();
    const res = await post(agent, trip(car, { from: day(-1), to: day(1) })).expect(422);
    expect(res.body.details.map((d) => d.path)).toContain('from');
  });

  it('rejects 31 days with 422', async () => {
    const car = await insertVehicle(db);
    const { agent } = await customer();
    await post(agent, trip(car, { from: day(1), to: day(31) })).expect(422);
  });

  it('rejects a driver on a self-drive-only car with 422', async () => {
    const car = await insertVehicle(db, { driver_option: 'self' });
    const { agent } = await customer();
    const res = await post(agent, trip(car, { withDriver: true })).expect(422);
    expect(res.body.details).toEqual([
      { path: 'withDriver', message: 'This car is not offered with a driver.' },
    ]);
    expect(await count('bookings')).toBe(0);
  });

  it('requires card details for a card payment', async () => {
    const car = await insertVehicle(db);
    const { agent } = await customer();
    const res = await post(agent, trip(car, { paymentMethod: 'card' })).expect(422);
    expect(res.body.details.map((d) => d.path)).toContain('card');
  });

  it('rejects a card number that fails the check', async () => {
    const car = await insertVehicle(db);
    const { agent } = await customer();
    const card = { ...CARD, number: '4242424242424241' };
    const res = await post(agent, trip(car, { paymentMethod: 'card', card })).expect(422);
    expect(res.body.details.map((d) => d.path)).toContain('card.number');
  });

  it.each(['paused', 'archived', 'draft'])('refuses a %s car with 409', async (status) => {
    const car = await insertVehicle(db, { status });
    const { agent } = await customer();
    const res = await post(agent, trip(car)).expect(409);
    expect(res.body.code).toBe('VEHICLE_NOT_BOOKABLE');
  });

  it('answers 404 for an unknown car', async () => {
    const { agent } = await customer();
    await post(agent, trip({ id: randomUUID() })).expect(404);
  });

  it('refuses dates that touch a holding booking with 409', async () => {
    const car = await insertVehicle(db);
    await insertBooking(db, car, { start_date: TO, end_date: day(14) });
    const { agent } = await customer();
    const res = await post(agent, trip(car)).expect(409);
    expect(res.body).toMatchObject({
      code: 'BOOKING_OVERLAP',
      error: 'Those dates were just booked. Please choose different dates.',
    });
  });

  it('refuses dates inside a blackout with 409', async () => {
    const car = await insertVehicle(db);
    await insertOne(db, 'availability_blocks', {
      vehicle_id: car.id,
      start_date: day(11),
      end_date: day(11),
    });
    const { agent } = await customer();
    const res = await post(agent, trip(car)).expect(409);
    expect(res.body.code).toBe('BOOKING_OVERLAP');
  });
});

describe('POST /api/bookings: access and idempotency', () => {
  it('needs a signed-in customer', async () => {
    const car = await insertVehicle(db);
    await post(agentFor(app), trip(car)).expect(401);
    const { agent } = await signedInAgent(app, db, { role: 'dealer' });
    await post(agent, trip(car)).expect(403);
  });

  it('needs a UUID Idempotency-Key header', async () => {
    const car = await insertVehicle(db);
    const { agent } = await customer();
    const res = await post(agent, trip(car), 'not-a-uuid').expect(422);
    expect(res.body.details).toEqual([
      { path: 'idempotencyKey', message: 'Send a UUID in the Idempotency-Key header.' },
    ]);
  });

  it('returns the same booking for the same key (200), creating one row', async () => {
    const car = await insertVehicle(db);
    const { agent } = await customer();
    const key = randomUUID();
    const first = await post(agent, trip(car), key).expect(201);
    const again = await post(agent, trip(car), key).expect(200);
    expect(again.body.booking.id).toBe(first.body.booking.id);
    expect(await count('bookings')).toBe(1);
    expect(await count('payments')).toBe(1);
  });

  it('keeps one booking when the same key arrives twice at once', async () => {
    const car = await insertVehicle(db);
    const { agent } = await customer();
    const key = randomUUID();
    const results = await Promise.all([post(agent, trip(car), key), post(agent, trip(car), key)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 201]);
    expect(new Set(results.map((r) => r.body.booking.id)).size).toBe(1);
    expect(await count('bookings')).toBe(1);
  });

  it('scopes keys per customer', async () => {
    const car = await insertVehicle(db);
    const key = randomUUID();
    const { agent: first } = await customer();
    const { agent: second } = await customer();
    await post(first, trip(car), key).expect(201);
    await post(second, trip(car, { from: day(20), to: day(21) }), key).expect(201);
  });
});

describe('POST /api/bookings: concurrency', () => {
  it('20 customers booking the same dates at once: exactly 1 succeeds', async () => {
    const car = await insertVehicle(db);
    // Insert the customers one by one (one test DB client), sign in and book all at once.
    const users = [];
    for (let i = 0; i < 20; i += 1) users.push(await insertUserWithPassword(db));
    const agents = await Promise.all(
      users.map(async ({ email }) => {
        const agent = agentFor(app);
        await agent.post('/api/auth/login').send({ email, password: TEST_PASSWORD }).expect(200);
        return agent;
      }),
    );
    const results = await Promise.all(agents.map((agent) => post(agent, trip(car))));

    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(19);
    for (const res of results.filter((r) => r.status === 409)) {
      expect(res.body.code).toBe('BOOKING_OVERLAP');
    }
    expect(await count('bookings')).toBe(1);
    expect(await count('payments')).toBe(1);
  });
});

describe('GET /api/bookings/:id and receipt', () => {
  async function booked() {
    const car = await insertVehicle(db);
    const { agent, user } = await customer();
    const res = await post(agent, trip(car, { paymentMethod: 'card', card: CARD })).expect(201);
    return { agent, user, car, booking: res.body.booking };
  }

  it('shows the customer their booking with its events', async () => {
    const { agent, booking } = await booked();
    const res = await agent.get(`/api/bookings/${booking.id}`).expect(200);
    expect(res.body.booking).toMatchObject({ id: booking.id, reference: booking.reference });
    expect(res.body.booking.events).toMatchObject([
      { fromStatus: null, toStatus: 'pending', actorRole: 'customer' },
    ]);
  });

  it('shows the owning dealer the booking but not the receipt', async () => {
    const { agent: dealer, user } = await signedInAgent(app, db, { role: 'dealer' });
    const dealership = await insertDealership(db, { user_id: user.id });
    const car = await insertVehicle(db, { dealership_id: dealership.id });
    const { agent } = await customer();
    const { booking } = (await post(agent, trip(car)).expect(201)).body;

    const res = await dealer.get(`/api/bookings/${booking.id}`).expect(200);
    expect(res.body.booking.customer).toMatchObject({ fullName: 'Test User' });
    await dealer.get(`/api/bookings/${booking.id}/receipt`).expect(403);
  });

  it('forbids other customers and other dealers', async () => {
    const { booking } = await booked();
    const { agent: stranger } = await customer();
    await stranger.get(`/api/bookings/${booking.id}`).expect(403);
    await stranger.get(`/api/bookings/${booking.id}/receipt`).expect(403);
    const { agent: otherDealer } = await signedInAgent(app, db, { role: 'dealer' });
    await otherDealer.get(`/api/bookings/${booking.id}`).expect(403);
  });

  it('answers 404 for unknown and malformed ids', async () => {
    const { agent } = await customer();
    await agent.get(`/api/bookings/${randomUUID()}`).expect(404);
    await agent.get('/api/bookings/not-a-uuid').expect(404);
    await agent.get(`/api/bookings/${randomUUID()}/receipt`).expect(404);
  });

  it('gives the customer a receipt with the breakdown and payment', async () => {
    const { agent, booking } = await booked();
    const res = await agent.get(`/api/bookings/${booking.id}/receipt`).expect(200);
    expect(res.body.receipt).toMatchObject({
      reference: booking.reference,
      price: { total: 30000, depositAmount: 50000 },
      payment: { method: 'card', status: 'authorised', cardLast4: '4242' },
      dealership: { phone: '+924200000000' },
    });
  });
});
