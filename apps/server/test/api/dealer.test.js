import { EARNINGS_CSV_COLUMNS } from '@autolink/shared';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../../src/app.js';
import { truncateAllTables } from '../../src/db/migrate.js';
import { closePool } from '../../src/db/pool.js';
import { signedInAgent } from '../helpers/api.js';
import {
  connectTestDb,
  insertBooking,
  insertDealership,
  insertOne,
  insertPayment,
  insertUser,
  insertVehicle,
  insertVehicleImage,
} from '../helpers/db.js';

const app = createApp();
/** @type {import('pg').Client} */
let db;

/** Noon in Karachi on Tue 15 Dec 2026. */
const NOW = new Date('2026-12-15T07:00:00.000Z');
const HOUR = 60 * 60 * 1000;
const ago = (ms) => new Date(NOW.getTime() - ms);

/** Extra columns each status needs to satisfy the booking CHECKs. */
const STATUS_COLUMNS = {
  active: { start_odometer: 40000 },
  completed: { start_odometer: 40000, end_odometer: 40400, extra_km_charge: 0 },
  cancelled: { cancelled_by: 'customer' },
};

/** A booking plus its payment. */
async function booking(car, start, end, overrides = {}) {
  const status = overrides.status ?? 'pending';
  const row = await insertBooking(db, car, {
    start_date: start,
    end_date: end,
    ...STATUS_COLUMNS[status],
    ...overrides,
  });
  await insertPayment(db, row);
  return row;
}

async function review(trip, rating, createdAt) {
  return insertOne(db, 'reviews', {
    booking_id: trip.id,
    vehicle_id: trip.vehicle_id,
    dealership_id: trip.dealership_id,
    customer_id: trip.customer_id,
    rating,
    cleanliness: rating,
    condition: rating,
    communication: rating,
    value: rating,
    created_at: createdAt,
  });
}

/**
 * A dealership with five cars and trips around 15 Dec 2026 (see the expected
 * numbers in each test):
 * - A active: Nov 10-12 completed card 30,000; Dec 1-3 completed card 30,000 + 1,500 extra km;
 *   Dec 13-15 active (returns today); Dec 20-22 cancelled.
 * - B active: Dec 15-16 confirmed (pickup today); Dec 27-28 pending, asked 23 h ago;
 *   blackout Dec 20-24.
 * - C paused, no photos: Nov 29 - Dec 2 completed cash 40,000.
 * - D draft, no photos. E archived.
 */
async function fleet() {
  const dealer = await signedInAgent(app, db, { role: 'dealer' });
  const dealership = await insertDealership(db, { user_id: dealer.user.id });
  const car = async (columns, photo = true) => {
    const row = await insertVehicle(db, { dealership_id: dealership.id, ...columns });
    if (photo) await insertVehicleImage(db, row.id);
    return row;
  };
  const a = await car({ make: 'Honda', model: 'Civic', year: 2023 });
  const b = await car({ make: 'Toyota', model: 'Corolla', year: 2022 });
  const c = await car({ make: 'Suzuki', model: 'Swift', year: 2021, status: 'paused' }, false);
  const d = await car({ make: 'Kia', model: 'Sportage', year: 2024, status: 'draft' }, false);
  const e = await car({ make: 'Hyundai', model: 'Tucson', year: 2020, status: 'archived' });

  const zara = await insertUser(db, { full_name: 'Zara "Z" Khan' });
  const novTrip = await booking(a, '2026-11-10', '2026-11-12', {
    status: 'completed',
    payment_method: 'card',
    customer_id: zara.id,
  });
  const decTrip = await booking(a, '2026-12-01', '2026-12-03', {
    status: 'completed',
    payment_method: 'card',
    extra_km_charge: 1500,
  });
  const returning = await booking(a, '2026-12-13', '2026-12-15', { status: 'active' });
  await booking(a, '2026-12-20', '2026-12-22', { status: 'cancelled' });
  const pickup = await booking(b, '2026-12-15', '2026-12-16', {
    status: 'confirmed',
    payment_method: 'card',
  });
  const request = await booking(b, '2026-12-27', '2026-12-28', { created_at: ago(23 * HOUR) });
  const blackout = await insertOne(db, 'availability_blocks', {
    vehicle_id: b.id,
    start_date: '2026-12-20',
    end_date: '2026-12-24',
    reason: 'Service',
  });
  await booking(c, '2026-11-29', '2026-12-02', { status: 'completed', customer_id: zara.id });
  await review(novTrip, 5, ago(30 * 24 * HOUR));
  const low = await review(decTrip, 2, ago(3 * 24 * HOUR));

  return { dealer, dealership, a, b, c, d, e, returning, pickup, request, blackout, low };
}

beforeAll(async () => {
  db = await connectTestDb();
});
beforeEach(async () => {
  await truncateAllTables(db);
  // Only Date is faked: pg and supertest keep real timers. Set before signing in.
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
});
afterEach(() => {
  vi.useRealTimers();
});
afterAll(async () => {
  await db.end();
  await closePool();
});

describe('GET /api/dealer/overview', () => {
  it('counts requests, handovers, utilisation, earnings and rating', async () => {
    const f = await fleet();
    const res = await f.dealer.agent.get('/api/dealer/overview').expect(200);

    expect(res.body.today).toBe('2026-12-15');
    expect(res.body.stats).toEqual({
      pendingRequests: 1,
      pickupsToday: 1,
      returnsToday: 1,
      // A 3 + 3 days, B 2, C 2 (Dec part of Nov 29 - Dec 2) = 10 booked;
      // A, B, C x 31 days = 93, minus B's 5 blackout days = 88 available.
      utilisation: { pct: 11, bookedDays: 10, availableDays: 88 },
      // Dec: 30,000 + 1,500 + 40,000; Nov: 30,000.
      earnings: { thisMonth: 71500, lastMonth: 30000, changePct: 138 },
      rating: { count: 2, average: 3.5 },
    });
  });

  it("lists today's pickups and returns", async () => {
    const f = await fleet();
    const { body } = await f.dealer.agent.get('/api/dealer/overview').expect(200);
    expect(body.agenda.map((i) => [i.bookingId, i.status])).toEqual([
      [f.pickup.id, 'confirmed'],
      [f.returning.id, 'active'],
    ]);
    expect(body.agenda[0].vehicle).toMatchObject({ make: 'Toyota', model: 'Corolla' });
  });

  it('raises alerts for an expiring request, a new low rating and cars without photos', async () => {
    const f = await fleet();
    const { body } = await f.dealer.agent.get('/api/dealer/overview').expect(200);
    const alerts = body.alerts.map((x) => [x.kind, x.bookingId ?? x.reviewId ?? x.vehicle.id]);
    expect(alerts).toEqual([
      ['request_expiring', f.request.id],
      ['low_rating', f.low.id],
      ['no_photos', f.d.id],
      ['no_photos', f.c.id],
    ]);
    expect(new Date(body.alerts[0].expiresAt).getTime()).toBe(ago(-1 * HOUR).getTime());
  });

  it('skips requests not yet near expiry and old low ratings', async () => {
    const f = await fleet();
    await db.query('UPDATE bookings SET created_at = $1 WHERE id = $2', [ago(HOUR), f.request.id]);
    await db.query('UPDATE reviews SET created_at = $1 WHERE id = $2', [
      ago(15 * 24 * HOUR),
      f.low.id,
    ]);
    const { body } = await f.dealer.agent.get('/api/dealer/overview').expect(200);
    expect(body.alerts.map((x) => x.kind)).toEqual(['no_photos', 'no_photos']);
  });

  it('reports no utilisation or change for a new dealership', async () => {
    const dealer = await signedInAgent(app, db, { role: 'dealer' });
    await insertDealership(db, { user_id: dealer.user.id });
    const { body } = await dealer.agent.get('/api/dealer/overview').expect(200);
    expect(body.stats.utilisation).toEqual({ pct: null, bookedDays: 0, availableDays: 0 });
    expect(body.stats.earnings).toEqual({ thisMonth: 0, lastMonth: 0, changePct: null });
    expect(body.stats.rating).toEqual({ count: 0, average: null });
  });

  it('is for dealers only', async () => {
    const customer = await signedInAgent(app, db, { role: 'customer' });
    await customer.agent.get('/api/dealer/overview').expect(403);
  });
});

describe('GET /api/dealer/vehicles utilisation', () => {
  it('gives each listed or paused car its utilisation this month', async () => {
    const f = await fleet();
    const { body } = await f.dealer.agent.get('/api/dealer/vehicles?pageSize=48').expect(200);
    const pct = Object.fromEntries(body.items.map((v) => [v.id, v.utilisationPct]));
    // A 6/31, B 2/26 (5 blackout days), C 2/31; drafts and archived cars have none.
    expect(pct).toEqual({ [f.a.id]: 19, [f.b.id]: 8, [f.c.id]: 6, [f.d.id]: null, [f.e.id]: null });
  });
});

describe('GET /api/dealer/calendar', () => {
  it('returns rows for current cars and bars for bookings and blackouts in range', async () => {
    const f = await fleet();
    const { body } = await f.dealer.agent
      .get('/api/dealer/calendar?from=2026-12-14&to=2026-12-20')
      .expect(200);

    expect(body.days).toHaveLength(7);
    expect(body.today).toBe('2026-12-15');
    expect(body.vehicles.map((v) => v.id).sort()).toEqual([f.a.id, f.b.id, f.c.id, f.d.id].sort());
    expect(body.vehicles.map((v) => v.status).slice(0, 2)).toEqual(['active', 'active']);
    const bars = body.bars.map((x) => [x.kind, x.id, x.startDate, x.endDate]);
    expect(bars).toEqual([
      ['booked', f.returning.id, '2026-12-13', '2026-12-15'],
      ['booked', f.pickup.id, '2026-12-15', '2026-12-16'],
      ['blackout', f.blackout.id, '2026-12-20', '2026-12-24'],
    ]);
  });

  it('marks requests as pending bars', async () => {
    const f = await fleet();
    const { body } = await f.dealer.agent
      .get('/api/dealer/calendar?from=2026-12-21&to=2026-12-31')
      .expect(200);
    expect(body.bars.find((x) => x.id === f.request.id)).toMatchObject({
      kind: 'pending',
      reference: f.request.reference,
      customerName: 'Test User',
    });
  });

  it('shows only the signed-in dealer’s cars', async () => {
    await fleet();
    const other = await signedInAgent(app, db, { role: 'dealer' });
    await insertDealership(db, { user_id: other.user.id });
    const { body } = await other.agent
      .get('/api/dealer/calendar?from=2026-12-01&to=2026-12-31')
      .expect(200);
    expect(body).toMatchObject({ vehicles: [], bars: [] });
  });

  it('rejects ranges over 62 days or backwards', async () => {
    const f = await fleet();
    await f.dealer.agent.get('/api/dealer/calendar?from=2026-12-01&to=2027-02-01').expect(422);
    await f.dealer.agent.get('/api/dealer/calendar?from=2026-12-10&to=2026-12-01').expect(422);
    await f.dealer.agent.get('/api/dealer/calendar').expect(422);
  });
});

describe('GET /api/dealer/earnings', () => {
  it('totals completed trips by return month, car and payment method', async () => {
    const f = await fleet();
    const { body } = await f.dealer.agent
      .get('/api/dealer/earnings?from=2026-10-01&to=2026-12-31')
      .expect(200);

    expect(body).toMatchObject({ total: 101500, trips: 3 });
    expect(body.months).toEqual([
      { month: '2026-10', total: 0, trips: 0 },
      { month: '2026-11', total: 30000, trips: 1 },
      { month: '2026-12', total: 71500, trips: 2 },
    ]);
    expect(body.byVehicle.map((v) => [v.vehicle.id, v.total, v.trips, v.days])).toEqual([
      [f.a.id, 61500, 2, 6],
      [f.c.id, 40000, 1, 4],
    ]);
    expect(body.byMethod).toEqual({ card: 61500, cash: 40000 });
  });

  it('dates a trip by its return date', async () => {
    const f = await fleet();
    // C's trip started in November but returned on 2 December.
    const { body } = await f.dealer.agent
      .get('/api/dealer/earnings?from=2026-11-01&to=2026-11-30')
      .expect(200);
    expect(body).toMatchObject({ total: 30000, trips: 1, byMethod: { card: 30000, cash: 0 } });
  });

  it('rejects ranges over 366 days and unknown groupings', async () => {
    const f = await fleet();
    await f.dealer.agent.get('/api/dealer/earnings?from=2025-01-01&to=2026-12-31').expect(422);
    await f.dealer.agent
      .get('/api/dealer/earnings?from=2026-12-01&to=2026-12-31&groupBy=week')
      .expect(422);
  });
});

describe('GET /api/dealer/earnings.csv', () => {
  it('downloads one row per completed trip with the documented columns', async () => {
    const f = await fleet();
    const res = await f.dealer.agent
      .get('/api/dealer/earnings.csv?from=2026-11-01&to=2026-12-31')
      .expect(200);

    expect(res.headers['content-type']).toMatch(/^text\/csv/);
    expect(res.headers['content-disposition']).toBe(
      'attachment; filename=autolink-earnings-2026-11-01-to-2026-12-31.csv',
    );
    const lines = res.text.trimEnd().split('\r\n');
    expect(lines[0]).toBe(EARNINGS_CSV_COLUMNS.join(','));
    expect(lines).toHaveLength(4);
    expect(lines[1]).toMatch(
      /^AL-T\d{5},2026-11-12,2023 Honda Civic,"Zara ""Z"" Khan",3,Card,30000,0,30000$/,
    );
    expect(lines[2]).toMatch(
      /,2026-12-02,2021 Suzuki Swift,"Zara ""Z"" Khan",4,Cash at pickup,40000,0,40000$/,
    );
    expect(lines[3]).toMatch(/,2026-12-03,2023 Honda Civic,Test User,3,Card,30000,1500,31500$/);
  });

  it('defuses cells that a spreadsheet would run as a formula', async () => {
    const f = await fleet();
    await db.query("UPDATE users SET full_name = '=HYPERLINK(1)' WHERE full_name LIKE 'Zara%'");
    const res = await f.dealer.agent
      .get('/api/dealer/earnings.csv?from=2026-11-01&to=2026-11-30')
      .expect(200);
    expect(res.text.split('\r\n')[1]).toContain(",'=HYPERLINK(1),");
  });

  it('is a header only when nothing was earned', async () => {
    const f = await fleet();
    const res = await f.dealer.agent
      .get('/api/dealer/earnings.csv?from=2026-01-01&to=2026-01-31')
      .expect(200);
    expect(res.text).toBe(`${EARNINGS_CSV_COLUMNS.join(',')}\r\n`);
  });
});

describe('/api/dealer/vehicles/:id/blocks', () => {
  const path = (car) => `/api/dealer/vehicles/${car.id}/blocks`;

  it('blocks free dates and lists current and future blackouts', async () => {
    const f = await fleet();
    await insertOne(db, 'availability_blocks', {
      vehicle_id: f.a.id,
      start_date: '2026-12-01',
      end_date: '2026-12-05',
    });
    const res = await f.dealer.agent
      .post(path(f.a))
      .send({ startDate: '2026-12-25', endDate: '2026-12-31', reason: 'Family wedding' })
      .expect(201);
    expect(res.body.block).toMatchObject({
      vehicleId: f.a.id,
      startDate: '2026-12-25',
      endDate: '2026-12-31',
      reason: 'Family wedding',
    });

    const list = await f.dealer.agent.get(path(f.a)).expect(200);
    expect(list.body.items.map((k) => k.startDate)).toEqual(['2026-12-25']);
  });

  it('rejects a blackout over a booking or a request with 409', async () => {
    const f = await fleet();
    const overBooking = await f.dealer.agent
      .post(path(f.b))
      .send({ startDate: '2026-12-16', endDate: '2026-12-18' })
      .expect(409);
    expect(overBooking.body.code).toBe('BLACKOUT_OVER_BOOKING');
    const overRequest = await f.dealer.agent
      .post(path(f.b))
      .send({ startDate: '2026-12-28', endDate: '2026-12-30' })
      .expect(409);
    expect(overRequest.body.code).toBe('BLACKOUT_OVER_BOOKING');
  });

  it('allows dates touched only by cancelled bookings; rejects overlapping blackouts', async () => {
    const f = await fleet();
    await f.dealer.agent
      .post(path(f.a))
      .send({ startDate: '2026-12-20', endDate: '2026-12-22' })
      .expect(201);
    const res = await f.dealer.agent
      .post(path(f.b))
      .send({ startDate: '2026-12-24', endDate: '2026-12-25' })
      .expect(409);
    expect(res.body.code).toBe('BLACKOUT_OVERLAP');
  });

  it('stops customers booking blocked dates', async () => {
    const f = await fleet();
    const customer = await signedInAgent(app, db, { role: 'customer' });
    const res = await customer.agent
      .post('/api/quotes')
      .send({ vehicleId: f.b.id, from: '2026-12-21', to: '2026-12-22' })
      .expect(200);
    expect(res.body.available).toBe(false);
  });

  it('validates dates: from today, 1-90 days', async () => {
    const f = await fleet();
    const post = (body) => f.dealer.agent.post(path(f.a)).send(body);
    await post({ startDate: '2026-12-14', endDate: '2026-12-14' }).expect(422);
    await post({ startDate: '2027-01-01', endDate: '2027-04-01' }).expect(422);
    await post({ startDate: '2027-01-10', endDate: '2027-01-01' }).expect(422);
    await post({ startDate: '2027-01-01', endDate: '2027-03-31' }).expect(201);
  });

  it("refuses another dealer's car, customers and archived cars", async () => {
    const f = await fleet();
    const other = await signedInAgent(app, db, { role: 'dealer' });
    await insertDealership(db, { user_id: other.user.id });
    const body = { startDate: '2027-01-01', endDate: '2027-01-02' };
    await other.agent.post(path(f.a)).send(body).expect(403);
    await other.agent.get(path(f.a)).expect(403);
    const customer = await signedInAgent(app, db, { role: 'customer' });
    await customer.agent.post(path(f.a)).send(body).expect(403);
    const archived = await f.dealer.agent.post(path(f.e)).send(body).expect(409);
    expect(archived.body.code).toBe('VEHICLE_READ_ONLY');
    await f.dealer.agent
      .post('/api/dealer/vehicles/00000000-0000-4000-8000-000000000000/blocks')
      .send(body)
      .expect(404);
  });

  it('deletes a blackout once; the dates become bookable', async () => {
    const f = await fleet();
    await f.dealer.agent.delete(`${path(f.b)}/${f.blackout.id}`).expect(204);
    await f.dealer.agent.delete(`${path(f.b)}/${f.blackout.id}`).expect(404);
    await f.dealer.agent.delete(`${path(f.a)}/not-a-uuid`).expect(404);
    const { rows } = await db.query('SELECT count(*)::int AS n FROM availability_blocks');
    expect(rows[0].n).toBe(0);
  });

  it("cannot delete a blackout through another car's path", async () => {
    const f = await fleet();
    await f.dealer.agent.delete(`${path(f.a)}/${f.blackout.id}`).expect(404);
  });
});
