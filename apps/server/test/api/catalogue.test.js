import { addDaysToDate, quote, todayInKarachi } from '@autolink/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../../src/app.js';
import { truncateAllTables } from '../../src/db/migrate.js';
import { closePool } from '../../src/db/pool.js';
import { agentFor } from '../helpers/api.js';
import {
  connectTestDb,
  insertBooking,
  insertDealership,
  insertOne,
  insertVehicle,
  insertVehicleImage,
} from '../helpers/db.js';

const app = createApp();
/** @type {import('pg').Client} */
let db;

const day = (n) => addDaysToDate(todayInKarachi(), n);
/** Trip used by most tests: days 10 to 12 from today. */
const FROM = day(10);
const TO = day(12);

/** Extra columns each booking status needs to satisfy the table's CHECKs. */
const STATUS_COLUMNS = {
  pending: {},
  confirmed: {},
  active: { start_odometer: 1000 },
  completed: { start_odometer: 1000, end_odometer: 1500, extra_km_charge: 0 },
  declined: { decline_reason: 'Car is in service.' },
  cancelled: { cancelled_by: 'customer', cancel_reason: 'Plans changed.' },
  expired: {},
};

const book = (vehicle, status, start, end) =>
  insertBooking(db, vehicle, {
    status,
    start_date: start,
    end_date: end,
    ...STATUS_COLUMNS[status],
  });

const search = (query = {}) => agentFor(app).get('/api/vehicles').query(query);
const ids = (res) => res.body.items.map((item) => item.id);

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

describe('GET /api/vehicles: availability', () => {
  it.each(['pending', 'confirmed', 'active'])(
    'hides cars with an overlapping %s booking',
    async (status) => {
      const busy = await insertVehicle(db);
      const free = await insertVehicle(db, { dealership_id: busy.dealership_id });
      await book(busy, status, day(11), day(14));
      const res = await search({ from: FROM, to: TO }).expect(200);
      expect(ids(res)).toEqual([free.id]);
    },
  );

  it.each(['completed', 'declined', 'cancelled', 'expired'])(
    'ignores %s bookings',
    async (status) => {
      const car = await insertVehicle(db);
      await book(car, status, day(10), day(12));
      const res = await search({ from: FROM, to: TO }).expect(200);
      expect(ids(res)).toEqual([car.id]);
    },
  );

  it('hides cars with a blackout in the range', async () => {
    const car = await insertVehicle(db);
    await insertOne(db, 'availability_blocks', {
      vehicle_id: car.id,
      start_date: day(12),
      end_date: day(20),
    });
    expect(ids(await search({ from: FROM, to: TO }))).toEqual([]);
    expect(ids(await search({ from: day(5), to: day(11) }))).toEqual([car.id]);
  });

  it('treats a return on the pickup day as a clash (no same-day handover)', async () => {
    const car = await insertVehicle(db);
    await book(car, 'confirmed', day(5), day(10));
    expect(ids(await search({ from: day(10), to: day(12) }))).toEqual([]);
    expect(ids(await search({ from: day(11), to: day(12) }))).toEqual([car.id]);
  });

  it('shows only live cars', async () => {
    const live = await insertVehicle(db);
    for (const status of ['draft', 'paused', 'archived', 'removed']) {
      await insertVehicle(db, { dealership_id: live.dealership_id, status });
    }
    const res = await search().expect(200);
    expect(ids(res)).toEqual([live.id]);
    expect(res.body.total).toBe(1);
  });
});

describe('GET /api/vehicles: filters', () => {
  it('combines every filter', async () => {
    const dealership = await insertDealership(db);
    const sunroof = await insertOne(db, 'features', {
      group: 'comfort',
      name: 'Sunroof',
      slug: 'sunroof',
    });
    const camera = await insertOne(db, 'features', {
      group: 'safety',
      name: 'Reverse camera',
      slug: 'reverse-camera',
    });
    const car = (overrides) =>
      insertVehicle(db, {
        dealership_id: dealership.id,
        category: 'suv',
        transmission: 'automatic',
        fuel: 'hybrid',
        seats: 7,
        price_per_day: 20000,
        instant_book: true,
        driver_option: 'both',
        driver_fee_per_day: 3000,
        ...overrides,
      });
    const match = await car({});
    const misses = [
      await car({ city: 'Karachi' }),
      await car({ category: 'sedan' }),
      await car({ transmission: 'manual' }),
      await car({ fuel: 'petrol' }),
      await car({ seats: 5 }),
      await car({ price_per_day: 9000 }),
      await car({ price_per_day: 31000 }),
      await car({ instant_book: false }),
      await car({ driver_option: 'self', driver_fee_per_day: null }),
    ];
    const onlySunroof = await car({});
    for (const vehicle of [match, ...misses]) {
      await insertOne(db, 'vehicle_features', { vehicle_id: vehicle.id, feature_id: sunroof.id });
      await insertOne(db, 'vehicle_features', { vehicle_id: vehicle.id, feature_id: camera.id });
    }
    await insertOne(db, 'vehicle_features', { vehicle_id: onlySunroof.id, feature_id: sunroof.id });

    const res = await search({
      city: 'Lahore',
      driver: 'driver',
      category: 'suv,van',
      transmission: 'automatic',
      fuel: ['hybrid', 'electric'],
      seatsMin: 6,
      priceMin: 10000,
      priceMax: 30000,
      features: 'sunroof,reverse-camera',
      instantBook: 'true',
    }).expect(200);
    expect(ids(res)).toEqual([match.id]);
  });

  it('self-drive includes cars offering both, with-driver excludes self-only cars', async () => {
    const self = await insertVehicle(db);
    const both = await insertVehicle(db, {
      dealership_id: self.dealership_id,
      driver_option: 'both',
      driver_fee_per_day: 2000,
    });
    const driver = await insertVehicle(db, {
      dealership_id: self.dealership_id,
      driver_option: 'driver',
      driver_fee_per_day: 2000,
    });
    expect(ids(await search({ driver: 'self', sort: 'newest' })).sort()).toEqual(
      [self.id, both.id].sort(),
    );
    expect(ids(await search({ driver: 'driver' })).sort()).toEqual([both.id, driver.id].sort());
  });

  it('422 for a sort outside the whitelist and other bad values', async () => {
    const res = await search({ sort: 'price; DROP TABLE vehicles' }).expect(422);
    expect(res.body.details).toEqual([{ path: 'sort', message: 'Unknown sort order.' }]);
    const category = await search({ category: 'boat' }).expect(422);
    expect(category.body.details.map((d) => d.path)).toEqual(['category.0']);
    const price = await search({ priceMin: 5000, priceMax: 2000 }).expect(422);
    expect(price.body.details.map((d) => d.path)).toEqual(['priceMax']);
  });

  it('422 when only one date is given or the pickup is in the past', async () => {
    await search({ from: FROM }).expect(422);
    await search({ from: day(-1), to: day(2) }).expect(422);
  });
});

describe('GET /api/vehicles: prices, sort and paging', () => {
  it('cards carry the shared quote, ordered by trip total', async () => {
    const dealership = await insertDealership(db);
    // Cheaper per day but no weekly discount, so dearer over 8 days.
    const plain = await insertVehicle(db, { dealership_id: dealership.id, price_per_day: 9500 });
    const discounted = await insertVehicle(db, {
      dealership_id: dealership.id,
      price_per_day: 10000,
      weekly_discount_pct: 15,
    });
    const from = day(3);
    const to = day(10);
    const res = await search({ from, to, sort: 'price_asc' }).expect(200);
    expect(ids(res)).toEqual([discounted.id, plain.id]);
    const card = res.body.items[0];
    expect(card.quote).toEqual(
      quote({
        vehicle: {
          pricePerDay: 10000,
          driverOption: 'self',
          weeklyDiscountPct: 15,
          monthlyDiscountPct: 0,
          depositAmount: 50000,
          kmPerDay: 200,
          extraKmFee: 20,
        },
        from,
        to,
      }),
    );
    expect(card.quote.total).toBe(68000);

    const daily = await search({ sort: 'price_asc' }).expect(200);
    expect(ids(daily)).toEqual([plain.id, discounted.id]);
    expect(daily.body.items[0].quote).toBeNull();
  });

  it('prices driver-only cars with the driver fee', async () => {
    await insertVehicle(db, { driver_option: 'driver', driver_fee_per_day: 3000 });
    const res = await search({ from: FROM, to: TO }).expect(200);
    expect(res.body.items[0].quote).toMatchObject({
      withDriver: true,
      driverTotal: 9000,
      total: 39000,
    });
  });

  it('flags a great deal at least 10% below the city-category average', async () => {
    const dealership = await insertDealership(db);
    const car = (price, overrides = {}) =>
      insertVehicle(db, { dealership_id: dealership.id, price_per_day: price, ...overrides });
    const cheap = await car(9000); // average (9000 + 11000 + 10000) / 3 = 10000
    const edge = await car(11000);
    const mid = await car(10000);
    const otherCity = await car(5000, { city: 'Karachi' });
    const res = await search({ sort: 'newest' }).expect(200);
    const deal = Object.fromEntries(res.body.items.map((i) => [i.id, i.greatDeal]));
    expect(deal).toEqual({
      [cheap.id]: true,
      [edge.id]: false,
      [mid.id]: false,
      [otherCity.id]: false,
    });
  });

  it('pages with a total, and keeps the total past the last page', async () => {
    const first = await insertVehicle(db);
    for (let i = 0; i < 4; i += 1) {
      await insertVehicle(db, { dealership_id: first.dealership_id });
    }
    const res = await search({ pageSize: 2, page: 2, sort: 'newest' }).expect(200);
    expect(res.body).toMatchObject({ page: 2, pageSize: 2, total: 5 });
    expect(res.body.items).toHaveLength(2);
    const past = await search({ pageSize: 2, page: 9 }).expect(200);
    expect(past.body).toMatchObject({ items: [], total: 5 });
    await search({ pageSize: 49 }).expect(422);
  });

  it('cards show the cover, rating, trips and dealership line', async () => {
    const car = await insertVehicle(db);
    await insertVehicleImage(db, car.id);
    const res = await search().expect(200);
    const card = res.body.items[0];
    expect(card.cover.urls[400]).toMatch(/\/uploads\/vehicles\/.+-400\.webp$/);
    expect(card).toMatchObject({ avgRating: null, reviewCount: 0, tripCount: 0 });
    expect(card.dealership).toEqual({
      id: car.dealership_id,
      businessName: expect.any(String),
      logoUrl: null,
      area: expect.any(String),
      city: expect.any(String),
    });
    expect(card).not.toHaveProperty('status');
    expect(card).not.toHaveProperty('dealershipId');
  });
});

describe('GET /api/vehicles/:id', () => {
  it('returns the car with features, rules, photos and the dealership', async () => {
    const car = await insertVehicle(db);
    await insertVehicleImage(db, car.id);
    await insertOne(db, 'vehicle_rules', {
      vehicle_id: car.id,
      rule_key: 'no_smoking',
      fine_amount: 5000,
    });
    const res = await agentFor(app).get(`/api/vehicles/${car.id}`).expect(200);
    const { vehicle } = res.body;
    expect(vehicle).toMatchObject({
      id: car.id,
      rules: [{ ruleKey: 'no_smoking', fineAmount: 5000 }],
    });
    expect(vehicle.images).toHaveLength(1);
    expect(vehicle.dealership).toMatchObject({ id: car.dealership_id, stats: expect.any(Object) });
    expect(vehicle.dealership).not.toHaveProperty('userId');
  });

  it('404 for cars that are not live, unknown ids and malformed ids', async () => {
    const draft = await insertVehicle(db, { status: 'draft' });
    await agentFor(app).get(`/api/vehicles/${draft.id}`).expect(404);
    await agentFor(app).get(`/api/vehicles/${crypto.randomUUID()}`).expect(404);
    await agentFor(app).get('/api/vehicles/not-a-uuid').expect(404);
  });
});

describe('GET /api/vehicles/:id/availability', () => {
  it('lists booked and blocked days clipped to the window, without booking details', async () => {
    const car = await insertVehicle(db);
    await book(car, 'confirmed', day(2), day(5));
    await book(car, 'cancelled', day(7), day(8));
    await insertOne(db, 'availability_blocks', {
      vehicle_id: car.id,
      start_date: day(9),
      end_date: day(30),
    });
    const res = await agentFor(app)
      .get(`/api/vehicles/${car.id}/availability`)
      .query({ from: day(3), to: day(20) })
      .expect(200);
    expect(res.body).toEqual({
      from: day(3),
      to: day(20),
      unavailable: [
        { from: day(3), to: day(5) },
        { from: day(9), to: day(20) },
      ],
    });
  });

  it('422 for a window over 120 days', async () => {
    const car = await insertVehicle(db);
    await agentFor(app)
      .get(`/api/vehicles/${car.id}/availability`)
      .query({ from: day(0), to: day(120) })
      .expect(422);
  });
});

describe('GET /api/vehicles/:id/similar', () => {
  it('up to four live cars in the same city, same category first', async () => {
    const car = await insertVehicle(db, { price_per_day: 10000 });
    const add = (overrides) =>
      insertVehicle(db, { dealership_id: car.dealership_id, ...overrides });
    const sameCategory = await add({ price_per_day: 30000 });
    const closest = await add({ category: 'suv', price_per_day: 10500 });
    const next = await add({ category: 'suv', price_per_day: 12000 });
    const third = await add({ category: 'hatchback', price_per_day: 14000 });
    await add({ category: 'van', price_per_day: 40000 });
    await add({ city: 'Karachi', price_per_day: 10000 });
    await add({ status: 'paused', price_per_day: 10000 });
    const res = await agentFor(app).get(`/api/vehicles/${car.id}/similar`).expect(200);
    expect(ids(res)).toEqual([sameCategory.id, closest.id, next.id, third.id]);
  });
});

describe('POST /api/quotes', () => {
  const post = (body) => agentFor(app).post('/api/quotes').send(body);

  it('equals the shared quote() and reports availability', async () => {
    const car = await insertVehicle(db, {
      price_per_day: 7000,
      driver_option: 'both',
      driver_fee_per_day: 2500,
      weekly_discount_pct: 10,
      monthly_discount_pct: 25,
    });
    const from = day(1);
    const to = day(28);
    const res = await post({ vehicleId: car.id, from, to, withDriver: true }).expect(200);
    expect(res.body).toEqual({
      available: true,
      quote: quote({
        vehicle: {
          pricePerDay: 7000,
          driverOption: 'both',
          driverFeePerDay: 2500,
          weeklyDiscountPct: 10,
          monthlyDiscountPct: 25,
          depositAmount: 50000,
          kmPerDay: 200,
          extraKmFee: 20,
        },
        from,
        to,
        withDriver: true,
      }),
    });
    expect(res.body.quote).toMatchObject({ days: 28, discountPct: 25, total: 217000 });

    await book(car, 'pending', to, day(30));
    const busy = await post({ vehicleId: car.id, from, to, withDriver: true }).expect(200);
    expect(busy.body.available).toBe(false);
  });

  it('matches the search card total for the same trip', async () => {
    const car = await insertVehicle(db, { weekly_discount_pct: 12 });
    const from = day(4);
    const to = day(12);
    const card = (await search({ from, to })).body.items[0];
    const res = await post({ vehicleId: car.id, from, to }).expect(200);
    expect(res.body.quote).toEqual(card.quote);
  });

  it('422 for a rental kind the car does not offer, and for bad dates', async () => {
    const car = await insertVehicle(db);
    const res = await post({ vehicleId: car.id, from: FROM, to: TO, withDriver: true }).expect(422);
    expect(res.body.details).toEqual([
      { path: 'withDriver', message: 'This car is not offered with a driver.' },
    ]);
    await post({ vehicleId: car.id, from: day(-1), to: TO }).expect(422);
    await post({ vehicleId: car.id, from: day(1), to: day(31) }).expect(422);
  });

  it('404 for a car that is not live', async () => {
    const car = await insertVehicle(db, { status: 'paused' });
    await post({ vehicleId: car.id, from: FROM, to: TO }).expect(404);
  });
});
