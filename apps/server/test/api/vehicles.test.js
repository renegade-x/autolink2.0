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
  insertVehicle,
  insertVehicleImage,
} from '../helpers/db.js';

const app = createApp();
/** @type {import('pg').Client} */
let db;

const basics = {
  make: 'Honda',
  model: 'Civic',
  variant: 'Oriel',
  year: 2023,
  category: 'sedan',
  transmission: 'automatic',
  fuel: 'petrol',
  seats: 5,
  bags: 3,
  city: 'Lahore',
  pickupArea: 'DHA Phase 5',
};
const pricing = {
  pricePerDay: 12000,
  driverOption: 'self',
  weeklyDiscountPct: 10,
  monthlyDiscountPct: 20,
  depositAmount: 40000,
  kmPerDay: 200,
  extraKmFee: 25,
  instantBook: false,
};

/** A signed-in dealer with a complete dealership (or an empty one). */
async function dealerWithDealership({ complete = true, ...overrides } = {}) {
  const { agent, user } = await signedInAgent(app, db, { role: 'dealer' });
  const dealership = complete
    ? await insertDealership(db, { user_id: user.id, ...overrides })
    : await insertOne(db, 'dealerships', { user_id: user.id });
  return { agent, user, dealership };
}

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

describe('GET /api/features', () => {
  it('lists the catalogue for anyone', async () => {
    await insertOne(db, 'features', { group: 'comfort', name: 'Sunroof', slug: 'sunroof' });
    const res = await agentFor(app).get('/api/features').expect(200);
    expect(res.body.items).toEqual([
      expect.objectContaining({ group: 'comfort', name: 'Sunroof', slug: 'sunroof' }),
    ]);
  });
});

describe('POST /api/dealer/vehicles (create draft)', () => {
  it('403 for customers', async () => {
    const { agent } = await signedInAgent(app, db);
    await agent.post('/api/dealer/vehicles').send({}).expect(403);
  });

  it('422 DEALERSHIP_INCOMPLETE until the profile is complete', async () => {
    const { agent } = await dealerWithDealership({ complete: false });
    const res = await agent.post('/api/dealer/vehicles').send(basics).expect(422);
    expect(res.body.code).toBe('DEALERSHIP_INCOMPLETE');
    expect(res.body.details[0].path).toBe('dealership');
  });

  it('starts empty but prefilled with city, area, default terms and rules', async () => {
    const { agent, dealership } = await dealerWithDealership({
      city: 'Islamabad',
      area: 'F-7',
      default_driver_option: 'both',
      default_driver_fee_per_day: 3500,
      default_km_per_day: 300,
    });
    await insertOne(db, 'dealership_default_rules', {
      dealership_id: dealership.id,
      rule_key: 'no_pets',
    });
    const res = await agent.post('/api/dealer/vehicles').send({}).expect(201);
    expect(res.body.vehicle).toMatchObject({
      status: 'draft',
      dealershipId: dealership.id,
      city: 'Islamabad',
      pickupArea: 'F-7',
      driverOption: 'both',
      driverFeePerDay: 3500,
      kmPerDay: 300,
      make: null,
      photoCount: 0,
      rules: [{ ruleKey: 'no_pets', customText: null, fineAmount: null }],
    });
  });

  it('the dealer’s own values win over the defaults', async () => {
    const { agent } = await dealerWithDealership({ default_km_per_day: 300 });
    const res = await agent
      .post('/api/dealer/vehicles')
      .send({ ...basics, kmPerDay: 150 })
      .expect(201);
    expect(res.body.vehicle).toMatchObject({ make: 'Honda', city: 'Lahore', kmPerDay: 150 });
  });

  it.each([
    [999, 422],
    [1000, 201],
    [500000, 201],
    [500001, 422],
  ])('price per day %i → %i', async (pricePerDay, status) => {
    const { agent } = await dealerWithDealership();
    const res = await agent.post('/api/dealer/vehicles').send({ pricePerDay }).expect(status);
    if (status === 422) expect(res.body.details[0].path).toBe('pricePerDay');
  });

  it('requires a driver fee when the car is offered with a driver', async () => {
    const { agent } = await dealerWithDealership();
    const res = await agent
      .post('/api/dealer/vehicles')
      .send({ driverOption: 'driver' })
      .expect(422);
    expect(res.body.details).toEqual([
      { path: 'driverFeePerDay', message: expect.stringMatching(/driver fee/i) },
    ]);
  });
});

describe('ownership', () => {
  it('another dealer gets 403 on every route for my car; unknown and malformed ids 404', async () => {
    const mine = await insertVehicle(db);
    const { agent } = await dealerWithDealership();
    const base = `/api/dealer/vehicles/${mine.id}`;
    await agent.get(base).expect(403);
    await agent.patch(base).send({ pricePerDay: 5000 }).expect(403);
    await agent.put(`${base}/features`).send({ featureIds: [] }).expect(403);
    await agent.put(`${base}/rules`).send({ rules: [] }).expect(403);
    await agent.post(`${base}/publish`).expect(403);
    await agent.patch(`${base}/status`).send({ status: 'paused' }).expect(403);
    await agent.post(`${base}/duplicate`).expect(403);
    await agent.get(`/api/dealer/vehicles/${crypto.randomUUID()}`).expect(404);
    await agent.get('/api/dealer/vehicles/123').expect(404);

    const { rows } = await db.query('SELECT price_per_day, status FROM vehicles WHERE id = $1', [
      mine.id,
    ]);
    expect(rows[0]).toEqual({ price_per_day: 10000, status: 'active' });
  });
});

describe('PATCH /api/dealer/vehicles/:id', () => {
  it('saves a step on a draft', async () => {
    const { agent } = await dealerWithDealership();
    const { body } = await agent.post('/api/dealer/vehicles').send(basics).expect(201);
    const res = await agent
      .patch(`/api/dealer/vehicles/${body.vehicle.id}`)
      .send(pricing)
      .expect(200);
    expect(res.body.vehicle).toMatchObject({ ...basics, ...pricing, status: 'draft' });
  });

  it('checks the driver fee against the saved record', async () => {
    const { agent } = await dealerWithDealership();
    const { body } = await agent.post('/api/dealer/vehicles').send(pricing).expect(201);
    const url = `/api/dealer/vehicles/${body.vehicle.id}`;
    const res = await agent.patch(url).send({ driverOption: 'both' }).expect(422);
    expect(res.body.details[0].path).toBe('driverFeePerDay');
    await agent.patch(url).send({ driverFeePerDay: 2500 }).expect(200);
    await agent.patch(url).send({ driverOption: 'both' }).expect(200);
  });

  it('422 for price limits', async () => {
    const { agent } = await dealerWithDealership();
    const { body } = await agent.post('/api/dealer/vehicles').send({}).expect(201);
    const res = await agent
      .patch(`/api/dealer/vehicles/${body.vehicle.id}`)
      .send({ pricePerDay: 600000 })
      .expect(422);
    expect(res.body.details[0]).toMatchObject({ path: 'pricePerDay' });
  });

  it('a live car must stay complete', async () => {
    const { agent, dealership } = await dealerWithDealership();
    const car = await insertVehicle(db, { dealership_id: dealership.id });
    const res = await agent
      .patch(`/api/dealer/vehicles/${car.id}`)
      .send({ driverOption: 'driver' })
      .expect(422);
    expect(res.body.details[0].path).toBe('driverFeePerDay');
  });

  it('409 VEHICLE_READ_ONLY for an archived car', async () => {
    const { agent, dealership } = await dealerWithDealership();
    const car = await insertVehicle(db, { dealership_id: dealership.id, status: 'archived' });
    const res = await agent
      .patch(`/api/dealer/vehicles/${car.id}`)
      .send({ pricePerDay: 9000 })
      .expect(409);
    expect(res.body.code).toBe('VEHICLE_READ_ONLY');
    await agent.put(`/api/dealer/vehicles/${car.id}/rules`).send({ rules: [] }).expect(409);
  });
});

describe('features and rules', () => {
  it('replaces the feature set and rejects unknown ids', async () => {
    const { agent, dealership } = await dealerWithDealership();
    const car = await insertVehicle(db, { dealership_id: dealership.id });
    const sunroof = await insertOne(db, 'features', {
      group: 'comfort',
      name: 'Sunroof',
      slug: 'sunroof',
    });
    const url = `/api/dealer/vehicles/${car.id}/features`;
    const res = await agent
      .put(url)
      .send({ featureIds: [sunroof.id] })
      .expect(200);
    expect(res.body.vehicle.featureIds).toEqual([sunroof.id]);
    const bad = await agent
      .put(url)
      .send({ featureIds: [crypto.randomUUID()] })
      .expect(422);
    expect(bad.body.details[0].path).toBe('featureIds');
  });

  it('replaces the rules, keeping their order', async () => {
    const { agent, dealership } = await dealerWithDealership();
    const car = await insertVehicle(db, { dealership_id: dealership.id });
    const rules = [
      { ruleKey: 'same_fuel' },
      { ruleKey: 'custom', customText: 'No off-road driving', fineAmount: 10000 },
      { ruleKey: 'no_smoking', fineAmount: 2000 },
    ];
    const res = await agent.put(`/api/dealer/vehicles/${car.id}/rules`).send({ rules }).expect(200);
    expect(res.body.vehicle.rules.map((r) => r.ruleKey)).toEqual([
      'same_fuel',
      'custom',
      'no_smoking',
    ]);
  });
});

describe('POST /api/dealer/vehicles/:id/publish', () => {
  it('422 with every blocker: profile, photos and missing fields', async () => {
    const { agent, dealership } = await dealerWithDealership({ complete: false });
    const draft = await insertVehicle(db, {
      dealership_id: dealership.id,
      status: 'draft',
      make: null,
    });
    const res = await agent.post(`/api/dealer/vehicles/${draft.id}/publish`).expect(422);
    expect(res.body.code).toBe('VEHICLE_NOT_READY');
    expect(res.body.details.map((d) => d.path)).toEqual(['dealership', 'photos', 'make']);
  });

  it('publishes a complete draft with a photo, once', async () => {
    const { agent, dealership } = await dealerWithDealership();
    const draft = await insertVehicle(db, { dealership_id: dealership.id, status: 'draft' });
    await insertVehicleImage(db, draft.id);
    const res = await agent.post(`/api/dealer/vehicles/${draft.id}/publish`).expect(200);
    expect(res.body.vehicle).toMatchObject({ status: 'active', photoCount: 1 });
    expect(res.body.vehicle.coverUrl).toMatch(/^\/uploads\/vehicles\//);
    const again = await agent.post(`/api/dealer/vehicles/${draft.id}/publish`).expect(409);
    expect(again.body.code).toBe('NOT_A_DRAFT');
  });
});

describe('PATCH /api/dealer/vehicles/:id/status', () => {
  async function liveCar(status = 'active') {
    const ctx = await dealerWithDealership();
    const car = await insertVehicle(db, { dealership_id: ctx.dealership.id, status });
    await insertVehicleImage(db, car.id);
    return { ...ctx, car, url: `/api/dealer/vehicles/${car.id}/status` };
  }

  it('pauses and reactivates', async () => {
    const { agent, url } = await liveCar();
    const paused = await agent.patch(url).send({ status: 'paused' }).expect(200);
    expect(paused.body.vehicle.status).toBe('paused');
    const active = await agent.patch(url).send({ status: 'active' }).expect(200);
    expect(active.body.vehicle.status).toBe('active');
  });

  it('archive is reversible (user decision 2026-12-06)', async () => {
    const { agent, url } = await liveCar();
    await agent.patch(url).send({ status: 'archived' }).expect(200);
    const back = await agent.patch(url).send({ status: 'paused' }).expect(200);
    expect(back.body.vehicle.status).toBe('paused');
  });

  it('409 VEHICLE_HAS_BOOKINGS when archiving with a pending, confirmed or active booking', async () => {
    const { agent, car, url } = await liveCar();
    const start = addDaysToDate(todayInKarachi(), 5);
    await insertBooking(db, car, {
      start_date: start,
      end_date: addDaysToDate(start, 2),
      status: 'confirmed',
    });
    const res = await agent.patch(url).send({ status: 'archived' }).expect(409);
    expect(res.body.code).toBe('VEHICLE_HAS_BOOKINGS');
    await agent.patch(url).send({ status: 'paused' }).expect(200);
  });

  it('archiving is fine when bookings are finished', async () => {
    const { agent, car, url } = await liveCar();
    await insertBooking(db, car, {
      start_date: addDaysToDate(todayInKarachi(), -10),
      end_date: addDaysToDate(todayInKarachi(), -8),
      status: 'completed',
      start_odometer: 1000,
      end_odometer: 1400,
      extra_km_charge: 0,
    });
    await insertBooking(db, car, {
      start_date: addDaysToDate(todayInKarachi(), 3),
      end_date: addDaysToDate(todayInKarachi(), 4),
      status: 'declined',
      decline_reason: 'Car is in service',
    });
    await agent.patch(url).send({ status: 'archived' }).expect(200);
  });

  it('going active again runs the publish checks', async () => {
    const { agent, car, url } = await liveCar('paused');
    await db.query('DELETE FROM vehicle_images WHERE vehicle_id = $1', [car.id]);
    const res = await agent.patch(url).send({ status: 'active' }).expect(422);
    expect(res.body.details.map((d) => d.path)).toEqual(['photos']);
  });

  it('409 INVALID_STATUS_CHANGE for a draft; same status is a no-op', async () => {
    const { agent, dealership } = await dealerWithDealership();
    const draft = await insertVehicle(db, { dealership_id: dealership.id, status: 'draft' });
    const res = await agent
      .patch(`/api/dealer/vehicles/${draft.id}/status`)
      .send({ status: 'paused' })
      .expect(409);
    expect(res.body.code).toBe('INVALID_STATUS_CHANGE');
    const { url } = await liveCar();
    await agent.patch(url).send({ status: 'active' }).expect(403);
  });

  it('422 for a status a dealer cannot set', async () => {
    const { agent, url } = await liveCar();
    await agent.patch(url).send({ status: 'removed' }).expect(422);
  });
});

describe('POST /api/dealer/vehicles/:id/duplicate', () => {
  it('copies fields, features and rules into a draft, without photos', async () => {
    const { agent, dealership } = await dealerWithDealership();
    const car = await insertVehicle(db, { dealership_id: dealership.id, status: 'archived' });
    await insertVehicleImage(db, car.id);
    const feature = await insertOne(db, 'features', { group: 'safety', name: 'ABS', slug: 'abs' });
    await insertOne(db, 'vehicle_features', { vehicle_id: car.id, feature_id: feature.id });
    await insertOne(db, 'vehicle_rules', { vehicle_id: car.id, rule_key: 'no_smoking' });

    const res = await agent.post(`/api/dealer/vehicles/${car.id}/duplicate`).expect(201);
    expect(res.body.vehicle).toMatchObject({
      make: 'Toyota',
      model: 'Corolla',
      pricePerDay: 10000,
      status: 'draft',
      photoCount: 0,
      featureIds: [feature.id],
      rules: [{ ruleKey: 'no_smoking', customText: null, fineAmount: null }],
    });
    expect(res.body.vehicle.id).not.toBe(car.id);
  });
});

describe('GET /api/dealer/vehicles (fleet)', () => {
  it('lists only my cars, filters by status and pages', async () => {
    const { agent, dealership } = await dealerWithDealership();
    await insertVehicle(db); // another dealership's car
    const cars = [];
    for (const status of ['active', 'active', 'paused', 'draft']) {
      cars.push(await insertVehicle(db, { dealership_id: dealership.id, status }));
    }
    await insertVehicleImage(db, cars[0].id);

    const all = await agent.get('/api/dealer/vehicles').expect(200);
    expect(all.body).toMatchObject({ page: 1, pageSize: 12, total: 4 });
    const withPhoto = all.body.items.find((item) => item.id === cars[0].id);
    expect(withPhoto).toMatchObject({ photoCount: 1, reviewCount: 0, tripCount: 0 });
    expect(withPhoto.coverUrl).toMatch(/-400\.webp$/);

    const active = await agent.get('/api/dealer/vehicles?status=active').expect(200);
    expect(active.body.total).toBe(2);

    const page2 = await agent.get('/api/dealer/vehicles?pageSize=3&page=2').expect(200);
    expect(page2.body).toMatchObject({ total: 4, page: 2 });
    expect(page2.body.items).toHaveLength(1);

    const past = await agent.get('/api/dealer/vehicles?page=9').expect(200);
    expect(past.body).toMatchObject({ total: 4, items: [] });
  });

  it('422 for an unknown status filter', async () => {
    const { agent } = await dealerWithDealership();
    await agent.get('/api/dealer/vehicles?status=sold').expect(422);
  });
});
