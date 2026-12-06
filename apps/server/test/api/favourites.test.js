import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../../src/app.js';
import { truncateAllTables } from '../../src/db/migrate.js';
import { closePool } from '../../src/db/pool.js';
import { agentFor, signedInAgent } from '../helpers/api.js';
import { connectTestDb, insertOne, insertVehicle } from '../helpers/db.js';

const app = createApp();
/** @type {import('pg').Client} */
let db;

const savedRows = async (userId) =>
  (await db.query('SELECT vehicle_id FROM favourites WHERE user_id = $1', [userId])).rows;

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

describe('favourites', () => {
  it('saves idempotently and lists live saved cars as cards, newest save first', async () => {
    const me = await signedInAgent(app, db, { role: 'customer' });
    const civic = await insertVehicle(db, { make: 'Honda', model: 'Civic' });
    const corolla = await insertVehicle(db, { make: 'Toyota', model: 'Corolla' });

    await me.agent.put(`/api/favourites/${civic.id}`).expect(204);
    await me.agent.put(`/api/favourites/${civic.id}`).expect(204);
    await me.agent.put(`/api/favourites/${corolla.id}`).expect(204);
    expect(await savedRows(me.user.id)).toHaveLength(2);

    const res = await me.agent.get('/api/favourites').expect(200);
    expect(res.body.total).toBe(2);
    expect(res.body.items.map((car) => car.model)).toEqual(['Corolla', 'Civic']);
    expect(res.body.items[0]).toMatchObject({
      id: corolla.id,
      pricePerDay: 10000,
      dealership: { businessName: 'Test Rentals' },
      cover: null,
      quote: null,
    });
  });

  it('removes idempotently', async () => {
    const me = await signedInAgent(app, db, { role: 'customer' });
    const car = await insertVehicle(db);
    await me.agent.put(`/api/favourites/${car.id}`).expect(204);
    await me.agent.delete(`/api/favourites/${car.id}`).expect(204);
    await me.agent.delete(`/api/favourites/${car.id}`).expect(204);
    expect(await savedRows(me.user.id)).toEqual([]);
  });

  it('keeps a paused car saved but hidden until it is live again', async () => {
    const me = await signedInAgent(app, db, { role: 'customer' });
    const car = await insertVehicle(db);
    await me.agent.put(`/api/favourites/${car.id}`).expect(204);
    await db.query("UPDATE vehicles SET status = 'paused' WHERE id = $1", [car.id]);
    expect((await me.agent.get('/api/favourites')).body).toEqual({ items: [], total: 0 });
    await db.query("UPDATE vehicles SET status = 'active' WHERE id = $1", [car.id]);
    expect((await me.agent.get('/api/favourites')).body.total).toBe(1);
  });

  it('refuses cars that are not live, unknown ids and malformed ids (404)', async () => {
    const me = await signedInAgent(app, db, { role: 'customer' });
    const draft = await insertVehicle(db, { status: 'paused' });
    await me.agent.put(`/api/favourites/${draft.id}`).expect(404);
    await me.agent.put(`/api/favourites/${randomUUID()}`).expect(404);
    await me.agent.put('/api/favourites/not-a-uuid').expect(404);
    expect(await savedRows(me.user.id)).toEqual([]);
  });

  it('keeps each customer’s list separate and is for customers only', async () => {
    const me = await signedInAgent(app, db, { role: 'customer' });
    const other = await signedInAgent(app, db, { role: 'customer' });
    const car = await insertVehicle(db);
    await me.agent.put(`/api/favourites/${car.id}`).expect(204);
    expect((await other.agent.get('/api/favourites')).body.total).toBe(0);

    const dealer = await signedInAgent(app, db, { role: 'dealer' });
    await dealer.agent.get('/api/favourites').expect(403);
    await dealer.agent.put(`/api/favourites/${car.id}`).expect(403);
    await agentFor(app).get('/api/favourites').expect(401);
    await agentFor(app).put(`/api/favourites/${car.id}`).expect(401);
  });
});

describe('GET /api/vehicles/compare', () => {
  async function threeCars() {
    const sunroof = await insertOne(db, 'features', {
      group: 'comfort',
      name: 'Sunroof',
      slug: 'sunroof',
    });
    const cars = [];
    for (const [model, price] of [
      ['Civic', 16000],
      ['Corolla', 10000],
      ['Sportage', 18000],
    ]) {
      cars.push(await insertVehicle(db, { model, price_per_day: price }));
    }
    await insertOne(db, 'vehicle_features', { vehicle_id: cars[0].id, feature_id: sunroof.id });
    await insertOne(db, 'vehicle_rules', {
      vehicle_id: cars[1].id,
      rule_key: 'no_smoking',
      fine_amount: 5000,
    });
    return cars;
  }

  it('returns 2-3 cars in the order given, with features and rules, for anyone', async () => {
    const [civic, corolla, sportage] = await threeCars();
    const ids = [sportage.id, civic.id, corolla.id].join(',');
    const res = await agentFor(app).get(`/api/vehicles/compare?ids=${ids}`).expect(200);
    expect(res.body.missing).toEqual([]);
    expect(res.body.vehicles.map((v) => v.model)).toEqual(['Sportage', 'Civic', 'Corolla']);
    expect(res.body.vehicles[1].features).toEqual([
      expect.objectContaining({ slug: 'sunroof', name: 'Sunroof' }),
    ]);
    expect(res.body.vehicles[2].rules).toEqual([
      expect.objectContaining({ ruleKey: 'no_smoking', fineAmount: 5000 }),
    ]);
    expect(res.body.vehicles[0]).toMatchObject({
      pricePerDay: 18000,
      depositAmount: 50000,
      kmPerDay: 200,
      instantBook: false,
    });
    expect(res.body.vehicles[0]).not.toHaveProperty('quote');
  });

  it('reports cars that are no longer listed instead of failing the link', async () => {
    const [civic, corolla] = await threeCars();
    await db.query("UPDATE vehicles SET status = 'archived' WHERE id = $1", [corolla.id]);
    const res = await agentFor(app)
      .get(`/api/vehicles/compare?ids=${civic.id},${corolla.id}`)
      .expect(200);
    expect(res.body.vehicles.map((v) => v.id)).toEqual([civic.id]);
    expect(res.body.missing).toEqual([corolla.id]);
  });

  it.each([
    ['one id', (c) => [c[0].id]],
    ['four ids', (c) => [...c.map((v) => v.id), randomUUID()]],
    ['the same id twice', (c) => [c[0].id, c[0].id]],
    ['a malformed id', (c) => [c[0].id, 'nope']],
    ['no ids', () => []],
  ])('refuses %s (422)', async (_name, pick) => {
    const cars = await threeCars();
    const ids = pick(cars).join(',');
    const res = await agentFor(app)
      .get(`/api/vehicles/compare${ids ? `?ids=${ids}` : ''}`)
      .expect(422);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });
});
