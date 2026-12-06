import { rm } from 'node:fs/promises';

import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../../src/app.js';
import { getEnv } from '../../src/config/env.js';
import { truncateAllTables } from '../../src/db/migrate.js';
import { closePool } from '../../src/db/pool.js';
import { agentFor, signedInAgent } from '../helpers/api.js';
import { connectTestDb, insertDealership, insertOne } from '../helpers/db.js';

const app = createApp();
/** @type {import('pg').Client} */
let db;

const profile = {
  businessName: 'Indus Car Hire',
  addressLine: '12 Shahrah-e-Faisal, Block 6',
  area: 'PECHS',
  city: 'Karachi',
  phone: '0213 4567890',
  openingHours: 'Daily 9:00-21:00',
  about: 'Clean cars, clear prices.',
};

/** A signed-in dealer whose dealership row is empty, as right after sign-up. */
async function newDealer() {
  const { agent, user } = await signedInAgent(app, db, { role: 'dealer' });
  const dealership = await insertOne(db, 'dealerships', { user_id: user.id });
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
  await rm(getEnv().UPLOAD_DIR, { recursive: true, force: true });
});

describe('GET /api/dealer/dealership', () => {
  it('401 for guests, 403 for customers', async () => {
    await agentFor(app).get('/api/dealer/dealership').expect(401);
    const { agent } = await signedInAgent(app, db);
    await agent.get('/api/dealer/dealership').expect(403);
  });

  it('reports an empty dealership as incomplete with empty defaults', async () => {
    const { agent } = await newDealer();
    const res = await agent.get('/api/dealer/dealership').expect(200);
    expect(res.body.dealership).toMatchObject({ businessName: null, isComplete: false });
    expect(res.body.dealership.defaults.rules).toEqual([]);
    expect(res.body.dealership.defaults.terms.kmPerDay).toBeNull();
  });
});

describe('PUT /api/dealer/dealership', () => {
  it('saves the profile and marks it complete (phone stored as digits)', async () => {
    const { agent } = await newDealer();
    const res = await agent.put('/api/dealer/dealership').send(profile).expect(200);
    expect(res.body.dealership).toMatchObject({
      businessName: 'Indus Car Hire',
      phone: '02134567890',
      isComplete: true,
    });
  });

  it('422 with field details for bad input', async () => {
    const { agent } = await newDealer();
    const res = await agent
      .put('/api/dealer/dealership')
      .send({ ...profile, city: 'Quetta', businessName: 'X' })
      .expect(422);
    expect(res.body.details.map((d) => d.path).sort()).toEqual(['businessName', 'city']);
  });

  it('only touches the signed-in dealer’s dealership', async () => {
    const other = await insertDealership(db);
    const { agent } = await newDealer();
    await agent.put('/api/dealer/dealership').send(profile).expect(200);
    const { rows } = await db.query('SELECT business_name FROM dealerships WHERE id = $1', [
      other.id,
    ]);
    expect(rows[0].business_name).toBe('Test Rentals');
  });
});

describe('PUT /api/dealer/dealership/defaults', () => {
  const defaults = {
    terms: { driverOption: 'both', driverFeePerDay: 3000, kmPerDay: 250, instantBook: true },
    rules: [
      { ruleKey: 'no_smoking', fineAmount: 5000 },
      { ruleKey: 'custom', customText: 'Return the car washed' },
    ],
  };

  it('saves terms and rules in order and returns them', async () => {
    const { agent } = await newDealer();
    const res = await agent.put('/api/dealer/dealership/defaults').send(defaults).expect(200);
    expect(res.body.defaults.terms).toMatchObject({
      driverOption: 'both',
      driverFeePerDay: 3000,
      kmPerDay: 250,
      instantBook: true,
      depositAmount: null,
    });
    expect(res.body.defaults.rules).toEqual([
      { ruleKey: 'no_smoking', customText: null, fineAmount: 5000 },
      { ruleKey: 'custom', customText: 'Return the car washed', fineAmount: null },
    ]);
  });

  it('replaces the previous set', async () => {
    const { agent } = await newDealer();
    await agent.put('/api/dealer/dealership/defaults').send(defaults).expect(200);
    const res = await agent
      .put('/api/dealer/dealership/defaults')
      .send({ terms: {}, rules: [] })
      .expect(200);
    expect(res.body.defaults.rules).toEqual([]);
    expect(res.body.defaults.terms.driverOption).toBeNull();
  });

  it('422 when a driver is offered without a fee', async () => {
    const { agent } = await newDealer();
    const res = await agent
      .put('/api/dealer/dealership/defaults')
      .send({ terms: { driverOption: 'driver' }, rules: [] })
      .expect(422);
    expect(res.body.details[0].path).toBe('terms.driverFeePerDay');
  });
});

describe('POST /api/dealer/dealership/logo', () => {
  it('stores a square WebP and returns its URL', async () => {
    const { agent } = await newDealer();
    const png = await sharp({
      create: { width: 400, height: 100, channels: 3, background: '#c8102e' },
    })
      .png()
      .toBuffer();
    const res = await agent
      .post('/api/dealer/dealership/logo')
      .attach('logo', png, 'logo.png')
      .expect(200);
    expect(res.body.dealership.logoUrl).toMatch(/^\/uploads\/logos\/.+\.webp$/);
    const file = await agentFor(app).get(res.body.dealership.logoUrl).expect(200);
    const meta = await sharp(file.body).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['webp', 256, 256]);
  });

  it('422 for a file that is not an image', async () => {
    const { agent } = await newDealer();
    const res = await agent
      .post('/api/dealer/dealership/logo')
      .attach('logo', Buffer.from('not an image'), 'logo.png')
      .expect(422);
    expect(res.body.details[0].path).toBe('logo');
  });
});

describe('GET /api/dealerships/:id', () => {
  it('returns the public profile with stats, without the owner id', async () => {
    const dealership = await insertDealership(db);
    const res = await agentFor(app).get(`/api/dealerships/${dealership.id}`).expect(200);
    expect(res.body.dealership).toMatchObject({ businessName: 'Test Rentals', city: 'Lahore' });
    expect(res.body.dealership.userId).toBeUndefined();
    expect(res.body.dealership.stats).toMatchObject({ tripsCompleted: 0, reviewCount: 0 });
  });

  it('404 for a dealership still onboarding, an unknown id and a malformed id', async () => {
    const { dealership } = await newDealer();
    await agentFor(app).get(`/api/dealerships/${dealership.id}`).expect(404);
    await agentFor(app).get(`/api/dealerships/${crypto.randomUUID()}`).expect(404);
    await agentFor(app).get('/api/dealerships/not-a-uuid').expect(404);
  });
});
