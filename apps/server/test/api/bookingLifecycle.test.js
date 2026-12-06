import { randomUUID } from 'node:crypto';

import {
  addDaysToDate,
  cancellationDeadline,
  canTransition,
  REQUESTABLE_STATUSES,
  todayInKarachi,
} from '@autolink/shared';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../../src/app.js';
import { truncateAllTables } from '../../src/db/migrate.js';
import { closePool } from '../../src/db/pool.js';
import { signedInAgent } from '../helpers/api.js';
import {
  connectTestDb,
  insertBooking,
  insertDealership,
  insertPayment,
  insertVehicle,
} from '../helpers/db.js';

const app = createApp();
/** @type {import('pg').Client} */
let db;

const day = (n) => addDaysToDate(todayInKarachi(), n);
const HOUR = 60 * 60 * 1000;
const REASON = 'The car needs an urgent repair.';

/** Extra columns each status needs to satisfy the table's CHECKs. */
const STATUS_COLUMNS = {
  pending: {},
  confirmed: {},
  active: { start_odometer: 1000 },
  completed: { start_odometer: 1000, end_odometer: 1500, extra_km_charge: 0 },
  declined: { decline_reason: 'Car is in service.' },
  cancelled: { cancelled_by: 'customer', cancel_reason: 'Plans changed.' },
  expired: {},
};
const STATUSES = Object.keys(STATUS_COLUMNS);

/** A dealer with a dealership and a customer, both signed in. */
async function parties() {
  const dealer = await signedInAgent(app, db, { role: 'dealer' });
  const dealership = await insertDealership(db, { user_id: dealer.user.id });
  const customer = await signedInAgent(app, db, { role: 'customer' });
  return { dealer, customer, dealership };
}

/**
 * A booking (with its payment) on a new car of the dealership.
 * @param {Awaited<ReturnType<typeof parties>>} p
 * @param {{ status?: string, start?: string, end?: string, method?: string,
 *   vehicle?: object, booking?: object }} [options]
 */
async function bookingFor(p, options = {}) {
  const { status = 'pending', start = day(10), method = 'card' } = options;
  const car = await insertVehicle(db, { dealership_id: p.dealership.id, ...options.vehicle });
  const booking = await insertBooking(db, car, {
    customer_id: p.customer.user.id,
    status,
    start_date: start,
    end_date: options.end ?? addDaysToDate(start, 2),
    payment_method: method,
    ...STATUS_COLUMNS[status],
    ...options.booking,
  });
  await insertPayment(db, booking);
  return booking;
}

const move = (agent, booking, body) => agent.post(`/api/bookings/${booking.id}/status`).send(body);

beforeAll(async () => {
  db = await connectTestDb();
});
beforeEach(async () => {
  await truncateAllTables(db);
});
afterEach(() => {
  vi.useRealTimers();
});
afterAll(async () => {
  await db.end();
  await closePool();
});

describe('POST /bookings/:id/status: the status machine by role', () => {
  /** Dates and body that satisfy the time rules for an allowed move. */
  function setupFor(from, to) {
    const start = from === 'confirmed' && to === 'active' ? day(0) : day(10);
    return { start, body: { to, reason: REASON, odometer: 1500 } };
  }

  it.each(['customer', 'dealer'])('allows exactly the PRD 5.8 moves for the %s', async (actor) => {
    const p = await parties();
    const agent = p[actor].agent;
    const outcomes = [];
    for (const from of STATUSES) {
      for (const to of REQUESTABLE_STATUSES) {
        const { start, body } = setupFor(from, to);
        const booking = await bookingFor(p, { status: from, start });
        const res = await move(agent, booking, body);
        outcomes.push(`${from}>${to}:${res.status}${res.body.code ? ` ${res.body.code}` : ''}`);
      }
    }
    const expected = STATUSES.flatMap((from) =>
      REQUESTABLE_STATUSES.map((to) =>
        canTransition(from, to, actor)
          ? `${from}>${to}:200`
          : `${from}>${to}:409 INVALID_TRANSITION`,
      ),
    );
    expect(outcomes).toEqual(expected);
  });

  it('never lets a person set expired or pending directly (422)', async () => {
    const p = await parties();
    const booking = await bookingFor(p);
    for (const to of ['expired', 'pending']) {
      await move(p.dealer.agent, booking, { to }).expect(422);
    }
  });

  it('forbids other customers, other dealers and admins; 404 for unknown ids', async () => {
    const p = await parties();
    const booking = await bookingFor(p);
    const stranger = await signedInAgent(app, db, { role: 'customer' });
    const otherDealer = await signedInAgent(app, db, { role: 'dealer' });
    const admin = await signedInAgent(app, db, { role: 'admin' });
    await move(stranger.agent, booking, { to: 'cancelled' }).expect(403);
    await move(otherDealer.agent, booking, { to: 'confirmed' }).expect(403);
    await move(admin.agent, booking, { to: 'confirmed' }).expect(403);
    await move(p.dealer.agent, { id: randomUUID() }, { to: 'confirmed' }).expect(404);
    await p.dealer.agent.post('/api/bookings/nope/status').send({ to: 'confirmed' }).expect(404);
  });
});

describe('POST /bookings/:id/status: answering requests', () => {
  it('accept confirms, charges the card, stamps the response and logs the dealer', async () => {
    const p = await parties();
    const booking = await bookingFor(p);
    const res = await move(p.dealer.agent, booking, { to: 'confirmed' }).expect(200);
    expect(res.body.booking).toMatchObject({ status: 'confirmed', payment: { status: 'paid' } });
    expect(res.body.booking.respondedAt).not.toBeNull();
    expect(res.body.booking.events.at(-1)).toMatchObject({
      fromStatus: 'pending',
      toStatus: 'confirmed',
      actorRole: 'dealer',
    });
  });

  it('decline needs a reason, then refunds the card and keeps the reason', async () => {
    const p = await parties();
    const booking = await bookingFor(p);
    const missing = await move(p.dealer.agent, booking, { to: 'declined' }).expect(422);
    expect(missing.body.details).toEqual([{ path: 'reason', message: 'Enter a reason.' }]);
    const res = await move(p.dealer.agent, booking, { to: 'declined', reason: REASON }).expect(200);
    expect(res.body.booking).toMatchObject({
      status: 'declined',
      declineReason: REASON,
      payment: { status: 'refunded' },
    });
    expect(res.body.booking.events.at(-1).note).toBe(REASON);
  });

  it('refuses to answer a request older than 24 hours (409)', async () => {
    const p = await parties();
    const booking = await bookingFor(p, {
      booking: { created_at: new Date(Date.now() - 25 * HOUR) },
    });
    const res = await move(p.dealer.agent, booking, { to: 'confirmed' }).expect(409);
    expect(res.body.code).toBe('REQUEST_EXPIRED');
  });

  it('lets the customer cancel a request any time; cash becomes void', async () => {
    const p = await parties();
    const booking = await bookingFor(p, { method: 'cash', start: day(1) });
    const res = await move(p.customer.agent, booking, { to: 'cancelled' }).expect(200);
    expect(res.body.booking).toMatchObject({
      status: 'cancelled',
      cancelledBy: 'customer',
      cancelReason: null,
      payment: { status: 'void' },
    });
  });

  it('one of two simultaneous moves wins; the other gets 409', async () => {
    const p = await parties();
    // Pickup today: once accepted, the customer's window is closed, so the moves exclude each other.
    const booking = await bookingFor(p, { start: day(0) });
    const results = await Promise.all([
      move(p.dealer.agent, booking, { to: 'confirmed' }),
      move(p.customer.agent, booking, { to: 'cancelled' }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const { rows } = await db.query('SELECT count(*)::int AS n FROM booking_events');
    expect(rows[0].n).toBe(1);
  });
});

describe('POST /bookings/:id/status: cancellation window (Asia/Karachi)', () => {
  /** Fakes only Date (pg and supertest keep real timers), then signs in. */
  async function atInstant(instant) {
    vi.useFakeTimers({ toFake: ['Date'], now: instant });
    return parties();
  }

  it('is open one millisecond before 24 h ahead of pickup-day midnight', async () => {
    const start = day(5);
    const p = await atInstant(cancellationDeadline(start).getTime() - 1);
    const booking = await bookingFor(p, { status: 'confirmed', start });
    const res = await move(p.customer.agent, booking, {
      to: 'cancelled',
      reason: 'Plans changed.',
    }).expect(200);
    expect(res.body.booking).toMatchObject({
      cancelledBy: 'customer',
      cancelReason: 'Plans changed.',
      payment: { status: 'refunded' },
    });
  });

  it('is closed at the deadline, with the deadline in the message', async () => {
    const start = day(5);
    const p = await atInstant(cancellationDeadline(start).getTime());
    const booking = await bookingFor(p, { status: 'confirmed', start });
    const res = await move(p.customer.agent, booking, { to: 'cancelled' }).expect(409);
    expect(res.body.code).toBe('CANCELLATION_CLOSED');
    expect(res.body.error).toMatch(/^Free cancellation ended on .+, 00:00\./);
  });

  it('still lets the dealer cancel late, with a reason', async () => {
    const p = await parties();
    const booking = await bookingFor(p, { status: 'confirmed', start: day(0) });
    await move(p.dealer.agent, booking, { to: 'cancelled' }).expect(422);
    const res = await move(p.dealer.agent, booking, { to: 'cancelled', reason: REASON }).expect(
      200,
    );
    expect(res.body.booking).toMatchObject({ cancelledBy: 'dealer', cancelReason: REASON });
  });
});

describe('POST /bookings/:id/status: pickup and return', () => {
  it('cannot mark picked up before the start date', async () => {
    const p = await parties();
    const booking = await bookingFor(p, { status: 'confirmed', start: day(1) });
    const res = await move(p.dealer.agent, booking, { to: 'active', odometer: 1000 }).expect(409);
    expect(res.body.code).toBe('PICKUP_TOO_EARLY');
  });

  it('pickup on the start date needs the odometer and marks cash paid', async () => {
    const p = await parties();
    const booking = await bookingFor(p, { status: 'confirmed', start: day(0), method: 'cash' });
    const missing = await move(p.dealer.agent, booking, { to: 'active' }).expect(422);
    expect(missing.body.details[0].path).toBe('odometer');
    const res = await move(p.dealer.agent, booking, { to: 'active', odometer: 45210 }).expect(200);
    expect(res.body.booking).toMatchObject({
      status: 'active',
      startOdometer: 45210,
      payment: { status: 'paid' },
    });
  });

  it('return charges extra km beyond the allowance', async () => {
    const p = await parties();
    // 3 days × 200 km = 600 km included; 700 km driven → 100 km × Rs 20.
    const booking = await bookingFor(p, { status: 'active', start: day(-2), end: day(0) });
    const res = await move(p.dealer.agent, booking, { to: 'completed', odometer: 1700 }).expect(
      200,
    );
    expect(res.body.booking).toMatchObject({
      status: 'completed',
      endOdometer: 1700,
      extraKmCharge: 2000,
    });
  });

  it('charges nothing inside the allowance', async () => {
    const p = await parties();
    const booking = await bookingFor(p, { status: 'active', start: day(-2), end: day(0) });
    const res = await move(p.dealer.agent, booking, { to: 'completed', odometer: 1600 });
    expect(res.body.booking.extraKmCharge).toBe(0);
  });

  it('refuses a return reading below the pickup reading', async () => {
    const p = await parties();
    const booking = await bookingFor(p, { status: 'active', start: day(-1), end: day(0) });
    const res = await move(p.dealer.agent, booking, { to: 'completed', odometer: 999 }).expect(422);
    expect(res.body.details).toEqual([
      {
        path: 'odometer',
        message: 'The return reading must be at least the pickup reading (1000 km).',
      },
    ]);
  });
});

describe('GET /bookings?tab (customer)', () => {
  it('puts each status in its tab, only the customer’s own', async () => {
    const p = await parties();
    for (const [i, status] of STATUSES.entries()) {
      await bookingFor(p, { status, start: day(i * 3 + 1) });
    }
    const other = await signedInAgent(app, db, { role: 'customer' });
    const car = await insertVehicle(db, { dealership_id: p.dealership.id });
    await insertPayment(
      db,
      await insertBooking(db, car, {
        customer_id: other.user.id,
        start_date: day(40),
        end_date: day(41),
      }),
    );

    const statusesIn = async (tab) => {
      const res = await p.customer.agent.get(`/api/bookings?tab=${tab}`).expect(200);
      return res.body.items.map((item) => item.status);
    };
    expect(await statusesIn('upcoming')).toEqual(['pending', 'confirmed']);
    expect(await statusesIn('active')).toEqual(['active']);
    expect(await statusesIn('past')).toEqual(['completed']);
    expect((await statusesIn('cancelled')).sort()).toEqual(['cancelled', 'declined', 'expired']);
  });

  it('pages, defaults to upcoming and refuses unknown tabs', async () => {
    const p = await parties();
    await bookingFor(p, { start: day(3) });
    await bookingFor(p, { start: day(1) });
    const res = await p.customer.agent.get('/api/bookings?pageSize=1').expect(200);
    expect(res.body).toMatchObject({ page: 1, pageSize: 1, total: 2 });
    expect(res.body.items[0]).toMatchObject({ startDate: day(1), vehicle: { make: 'Toyota' } });
    expect(res.body.items[0].customer).toBeUndefined();
    await p.customer.agent.get('/api/bookings?tab=soon').expect(422);
    await p.dealer.agent.get('/api/bookings').expect(403);
  });
});

describe('dealer lists', () => {
  it('GET /dealer/requests: own pending requests, oldest first, with expiry time', async () => {
    const p = await parties();
    const older = await bookingFor(p, {
      booking: { created_at: new Date(Date.now() - 3 * HOUR) },
    });
    const newer = await bookingFor(p, { start: day(20) });
    await bookingFor(p, { status: 'confirmed', start: day(30) });
    const elsewhere = await parties();
    await bookingFor(elsewhere);

    const res = await p.dealer.agent.get('/api/dealer/requests').expect(200);
    expect(res.body.items.map((item) => item.id)).toEqual([older.id, newer.id]);
    const created = new Date(res.body.items[0].createdAt).getTime();
    expect(new Date(res.body.items[0].expiresAt).getTime()).toBe(created + 24 * HOUR);
    expect(res.body.items[0].customer).toMatchObject({ fullName: 'Test User' });
    await p.customer.agent.get('/api/dealer/requests').expect(403);
  });

  it('GET /dealer/bookings filters by status, car and overlapping dates', async () => {
    const p = await parties();
    const a = await bookingFor(p, { status: 'confirmed', start: day(5), end: day(7) });
    const b = await bookingFor(p, { status: 'pending', start: day(10), end: day(12) });
    const ids = async (query) =>
      (await p.dealer.agent.get('/api/dealer/bookings').query(query).expect(200)).body.items.map(
        (item) => item.id,
      );

    expect(await ids({})).toEqual([b.id, a.id]);
    expect(await ids({ status: 'confirmed' })).toEqual([a.id]);
    expect(await ids({ vehicleId: b.vehicle_id })).toEqual([b.id]);
    expect(await ids({ from: day(7), to: day(9) })).toEqual([a.id]);
    expect(await ids({ from: day(8), to: day(9) })).toEqual([]);
    await p.dealer.agent
      .get('/api/dealer/bookings')
      .query({ from: day(9), to: day(8) })
      .expect(422);
  });
});
