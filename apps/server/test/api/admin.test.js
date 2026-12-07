import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../../src/app.js';
import { truncateAllTables } from '../../src/db/migrate.js';
import { closePool } from '../../src/db/pool.js';
import { agentFor, insertUserWithPassword, signedInAgent, TEST_PASSWORD } from '../helpers/api.js';
import {
  connectTestDb,
  insertBooking,
  insertDealership,
  insertPayment,
  insertUser,
  insertVehicle,
} from '../helpers/db.js';

const app = createApp();
/** @type {import('pg').Client} */
let db;

/** Noon in Karachi on Tue 15 Dec 2026. */
const NOW = new Date('2026-12-15T07:00:00.000Z');
const MISSING_ID = '00000000-0000-4000-8000-000000000000';

/** Extra columns each status needs to satisfy the booking CHECKs. */
const STATUS_COLUMNS = {
  active: { start_odometer: 40000 },
  completed: { start_odometer: 40000, end_odometer: 40400, extra_km_charge: 0 },
};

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

const signInAdmin = () => signedInAgent(app, db, { role: 'admin', full_name: 'Site Admin' });

const login = (email) =>
  agentFor(app).post('/api/auth/login').send({ email, password: TEST_PASSWORD });

beforeAll(async () => {
  db = await connectTestDb();
});
beforeEach(async () => {
  await truncateAllTables(db);
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
});
afterEach(() => {
  vi.useRealTimers();
});
afterAll(async () => {
  await db.end();
  await closePool();
});

describe('admin permissions', () => {
  const routes = [
    ['get', '/api/admin/users'],
    ['patch', `/api/admin/users/${MISSING_ID}/status`],
    ['get', '/api/admin/vehicles'],
    ['patch', `/api/admin/vehicles/${MISSING_ID}/remove`],
  ];

  it.each(routes)('%s %s is 401 for guests', async (method, path) => {
    await agentFor(app)[method](path).send({ status: 'suspended' }).expect(401);
  });

  it.each(['customer', 'dealer'])('every admin route is 403 for a %s', async (role) => {
    const { agent } = await signedInAgent(app, db, { role });
    for (const [method, path] of routes) {
      await agent[method](path).send({ status: 'suspended' }).expect(403);
    }
  });
});

describe('GET /api/admin/users', () => {
  async function people() {
    const admin = await signInAdmin();
    const ayesha = await insertUser(db, {
      full_name: 'Ayesha Malik',
      email: 'ayesha@mail.test',
      created_at: '2026-12-01T10:00:00Z',
    });
    const bilal = await insertUser(db, {
      full_name: 'Bilal Ahmed',
      email: 'bilal@mail.test',
      status: 'suspended',
      created_at: '2026-12-02T10:00:00Z',
    });
    const dealership = await insertDealership(db, { business_name: 'Prestige Rentals' });
    return { admin, ayesha, bilal, dealership };
  }

  it('lists every account newest first with its dealership', async () => {
    const p = await people();
    const { body } = await p.admin.agent.get('/api/admin/users').expect(200);
    expect(body.total).toBe(4);
    expect(body.items.map((u) => u.fullName)).toEqual([
      'Test User',
      'Site Admin',
      'Bilal Ahmed',
      'Ayesha Malik',
    ]);
    const dealer = body.items.find((u) => u.role === 'dealer');
    expect(dealer.dealership).toEqual({ id: p.dealership.id, businessName: 'Prestige Rentals' });
    expect(body.items.find((u) => u.id === p.ayesha.id)).toEqual({
      id: p.ayesha.id,
      fullName: 'Ayesha Malik',
      email: 'ayesha@mail.test',
      phone: null,
      role: 'customer',
      status: 'active',
      createdAt: '2026-12-01T10:00:00.000Z',
      dealership: null,
    });
    expect(JSON.stringify(body)).not.toMatch(/password|token/i);
  });

  it('searches name and email, and filters role and status', async () => {
    const p = await people();
    const names = async (query) =>
      (await p.admin.agent.get('/api/admin/users').query(query).expect(200)).body.items.map(
        (u) => u.fullName,
      );
    expect(await names({ q: 'malik' })).toEqual(['Ayesha Malik']);
    expect(await names({ q: 'BILAL@' })).toEqual(['Bilal Ahmed']);
    expect(await names({ role: 'dealer' })).toEqual(['Test User']);
    expect(await names({ status: 'suspended' })).toEqual(['Bilal Ahmed']);
    expect(await names({ q: 'mail.test', role: 'customer', status: 'active' })).toEqual([
      'Ayesha Malik',
    ]);
  });

  it('treats % and _ in the search as plain text', async () => {
    const p = await people();
    const res = await p.admin.agent.get('/api/admin/users').query({ q: '%' }).expect(200);
    expect(res.body.total).toBe(0);
    await p.admin.agent.get('/api/admin/users').query({ q: '_' }).expect(200);
  });

  it('pages the list', async () => {
    const p = await people();
    const res = await p.admin.agent
      .get('/api/admin/users')
      .query({ page: 2, pageSize: 3 })
      .expect(200);
    expect(res.body).toMatchObject({ page: 2, pageSize: 3, total: 4 });
    expect(res.body.items.map((u) => u.fullName)).toEqual(['Ayesha Malik']);
  });

  it('is 422 for an unknown role or status', async () => {
    const { agent } = await signInAdmin();
    const res = await agent.get('/api/admin/users').query({ role: 'owner' }).expect(422);
    expect(res.body.details[0].path).toBe('role');
    await agent.get('/api/admin/users').query({ status: 'banned' }).expect(422);
  });
});

describe('PATCH /api/admin/users/:id/status', () => {
  it("suspends a user and ends the user's existing session", async () => {
    const admin = await signInAdmin();
    const customer = await signedInAgent(app, db);
    await customer.agent.get('/api/bookings').expect(200);

    const res = await admin.agent
      .patch(`/api/admin/users/${customer.user.id}/status`)
      .send({ status: 'suspended' })
      .expect(200);
    expect(res.body).toMatchObject({ id: customer.user.id, status: 'suspended' });

    await customer.agent.get('/api/bookings').expect(401);
    const me = await customer.agent.get('/api/auth/me').expect(200);
    expect(me.body.user).toBeNull();
    const again = await login(customer.user.email).expect(403);
    expect(again.body.code).toBe('ACCOUNT_SUSPENDED');
  });

  it('reactivates a user, who can sign in again', async () => {
    const admin = await signInAdmin();
    const user = await insertUserWithPassword(db, { status: 'suspended' });
    const res = await admin.agent
      .patch(`/api/admin/users/${user.id}/status`)
      .send({ status: 'active' })
      .expect(200);
    expect(res.body.status).toBe('active');
    await login(user.email).expect(200);
  });

  it('bumps the token version only when the status changes', async () => {
    const admin = await signInAdmin();
    const user = await insertUser(db);
    const version = async () =>
      (await db.query('SELECT token_version FROM users WHERE id = $1', [user.id])).rows[0]
        .token_version;
    const path = `/api/admin/users/${user.id}/status`;
    await admin.agent.patch(path).send({ status: 'active' }).expect(200);
    expect(await version()).toBe(0);
    await admin.agent.patch(path).send({ status: 'suspended' }).expect(200);
    await admin.agent.patch(path).send({ status: 'suspended' }).expect(200);
    expect(await version()).toBe(1);
  });

  it('refuses admin accounts, its own included', async () => {
    const admin = await signInAdmin();
    const other = await insertUser(db, { role: 'admin' });
    for (const id of [admin.user.id, other.id]) {
      const res = await admin.agent
        .patch(`/api/admin/users/${id}/status`)
        .send({ status: 'suspended' })
        .expect(403);
      expect(res.body.code).toBe('ADMIN_ACCOUNT');
    }
    await admin.agent.get('/api/admin/users').expect(200);
  });

  it('is 404 for a missing or invalid id and 422 for an unknown status', async () => {
    const { agent } = await signInAdmin();
    await agent
      .patch(`/api/admin/users/${MISSING_ID}/status`)
      .send({ status: 'active' })
      .expect(404);
    await agent.patch('/api/admin/users/nope/status').send({ status: 'active' }).expect(404);
    const user = await insertUser(db);
    const res = await agent
      .patch(`/api/admin/users/${user.id}/status`)
      .send({ status: 'banned' })
      .expect(422);
    expect(res.body.details[0].path).toBe('status');
  });
});

describe('GET /api/admin/vehicles', () => {
  it('lists every listing with its dealership and open bookings', async () => {
    const admin = await signInAdmin();
    const prestige = await insertDealership(db, { business_name: 'Prestige Rentals' });
    const civic = await insertVehicle(db, {
      dealership_id: prestige.id,
      make: 'Honda',
      model: 'Civic',
      variant: 'RS Turbo',
      year: 2023,
      created_at: '2026-12-02T10:00:00Z',
    });
    const corolla = await insertVehicle(db, {
      status: 'paused',
      created_at: '2026-12-01T10:00:00Z',
    });
    await booking(civic, '2026-12-20', '2026-12-22');
    await booking(civic, '2026-12-24', '2026-12-25', { status: 'confirmed' });
    await booking(civic, '2026-12-14', '2026-12-16', { status: 'active' });

    const { body } = await admin.agent.get('/api/admin/vehicles').expect(200);
    expect(body.total).toBe(2);
    expect(body.items[0]).toEqual({
      id: civic.id,
      make: 'Honda',
      model: 'Civic',
      variant: 'RS Turbo',
      year: 2023,
      city: 'Lahore',
      status: 'active',
      pricePerDay: 10000,
      openBookings: 2,
      createdAt: '2026-12-02T10:00:00.000Z',
      dealership: { id: prestige.id, businessName: 'Prestige Rentals' },
    });
    expect(body.items[1]).toMatchObject({ id: corolla.id, openBookings: 0 });

    const ids = async (query) =>
      (await admin.agent.get('/api/admin/vehicles').query(query).expect(200)).body.items.map(
        (v) => v.id,
      );
    expect(await ids({ q: '2023 honda civic' })).toEqual([civic.id]);
    expect(await ids({ q: 'turbo' })).toEqual([civic.id]);
    expect(await ids({ q: 'prestige' })).toEqual([civic.id]);
    expect(await ids({ status: 'paused' })).toEqual([corolla.id]);
    await admin.agent.get('/api/admin/vehicles').query({ status: 'sold' }).expect(422);
  });
});

describe('PATCH /api/admin/vehicles/:id/remove', () => {
  async function listing() {
    const admin = await signInAdmin();
    const dealer = await signedInAgent(app, db, { role: 'dealer' });
    const dealership = await insertDealership(db, {
      user_id: dealer.user.id,
      business_name: 'Prestige Rentals',
    });
    const car = await insertVehicle(db, {
      dealership_id: dealership.id,
      make: 'Honda',
      model: 'Civic',
      year: 2023,
    });
    const customer = await insertUser(db, { full_name: 'Ayesha Malik' });
    const pending = await booking(car, '2026-12-20', '2026-12-22', {
      payment_method: 'card',
      customer_id: customer.id,
    });
    const confirmed = await booking(car, '2026-12-24', '2026-12-25', { status: 'confirmed' });
    const active = await booking(car, '2026-12-14', '2026-12-16', { status: 'active' });
    const completed = await booking(car, '2026-12-01', '2026-12-03', { status: 'completed' });
    return { admin, dealer, car, customer, pending, confirmed, active, completed };
  }

  const bookingRow = async (id) =>
    (
      await db.query(
        `SELECT b.status, b.cancelled_by, b.cancel_reason, p.status AS payment_status
         FROM bookings b JOIN payments p ON p.booking_id = b.id WHERE b.id = $1`,
        [id],
      )
    ).rows[0];

  it('removes the car and cancels its pending and confirmed bookings as the system', async () => {
    const l = await listing();
    const res = await l.admin.agent.patch(`/api/admin/vehicles/${l.car.id}/remove`).expect(200);
    expect(res.body).toEqual({ id: l.car.id, status: 'removed', cancelledBookings: 2 });

    const { rows } = await db.query('SELECT status FROM vehicles WHERE id = $1', [l.car.id]);
    expect(rows[0].status).toBe('removed');
    expect(await bookingRow(l.pending.id)).toEqual({
      status: 'cancelled',
      cancelled_by: 'system',
      cancel_reason: 'This car was removed from AutoLink.',
      payment_status: 'refunded',
    });
    expect(await bookingRow(l.confirmed.id)).toMatchObject({
      status: 'cancelled',
      payment_status: 'void',
    });
    expect((await bookingRow(l.active.id)).status).toBe('active');
    expect((await bookingRow(l.completed.id)).status).toBe('completed');

    const events = await db.query(
      `SELECT booking_id, from_status, to_status, actor_role, actor_id FROM booking_events
       WHERE to_status = 'cancelled' ORDER BY from_status`,
    );
    expect(events.rows).toEqual([
      {
        booking_id: l.pending.id,
        from_status: 'pending',
        to_status: 'cancelled',
        actor_role: 'system',
        actor_id: null,
      },
      {
        booking_id: l.confirmed.id,
        from_status: 'confirmed',
        to_status: 'cancelled',
        actor_role: 'system',
        actor_id: null,
      },
    ]);
  });

  it('tells each affected customer and the dealer', async () => {
    const l = await listing();
    await l.admin.agent.patch(`/api/admin/vehicles/${l.car.id}/remove`).expect(200);

    const { rows } = await db.query(
      `SELECT user_id, type, title, body, link FROM notifications ORDER BY type, link`,
    );
    const toCustomer = rows.filter((n) => n.type === 'booking.cancelled');
    expect(toCustomer.map((n) => n.link).sort()).toEqual(
      [`/bookings/${l.pending.id}`, `/bookings/${l.confirmed.id}`].sort(),
    );
    expect(toCustomer.find((n) => n.user_id === l.customer.id)).toMatchObject({
      title: 'Booking cancelled',
      body: 'The 2023 Honda Civic is no longer listed on AutoLink, so your booking for 20 to 22 Dec was cancelled. Any card payment is refunded.',
    });
    expect(rows.find((n) => n.type === 'vehicle.removed')).toEqual({
      user_id: l.dealer.user.id,
      type: 'vehicle.removed',
      title: 'Listing removed',
      body: 'AutoLink removed your 2023 Honda Civic listing. 2 open bookings were cancelled and the customers told.',
      link: '/dealer/fleet',
    });
  });

  it('takes the car out of search and its page, and locks it for the dealer', async () => {
    const l = await listing();
    const before = await agentFor(app).get('/api/vehicles').expect(200);
    expect(before.body.items.map((v) => v.id)).toContain(l.car.id);

    await l.admin.agent.patch(`/api/admin/vehicles/${l.car.id}/remove`).expect(200);

    const after = await agentFor(app).get('/api/vehicles').expect(200);
    expect(after.body.items.map((v) => v.id)).not.toContain(l.car.id);
    await agentFor(app).get(`/api/vehicles/${l.car.id}`).expect(404);
    const edit = await l.dealer.agent
      .patch(`/api/dealer/vehicles/${l.car.id}`)
      .send({ pricePerDay: 9000 })
      .expect(409);
    expect(edit.body.code).toBe('VEHICLE_READ_ONLY');
    await l.dealer.agent
      .patch(`/api/dealer/vehicles/${l.car.id}/status`)
      .send({ status: 'active' })
      .expect(409);
  });

  it('is 409 when the car is already removed, 404 when it does not exist', async () => {
    const l = await listing();
    await l.admin.agent.patch(`/api/admin/vehicles/${l.car.id}/remove`).expect(200);
    const again = await l.admin.agent.patch(`/api/admin/vehicles/${l.car.id}/remove`).expect(409);
    expect(again.body.code).toBe('ALREADY_REMOVED');
    await l.admin.agent.patch(`/api/admin/vehicles/${MISSING_ID}/remove`).expect(404);
    await l.admin.agent.patch('/api/admin/vehicles/nope/remove').expect(404);
  });

  it('removes a car with no bookings and says so to the dealer', async () => {
    const admin = await signInAdmin();
    const car = await insertVehicle(db, { status: 'draft' });
    const res = await admin.agent.patch(`/api/admin/vehicles/${car.id}/remove`).expect(200);
    expect(res.body.cancelledBookings).toBe(0);
    const { rows } = await db.query(`SELECT body FROM notifications`);
    expect(rows.map((n) => n.body)).toEqual([
      'AutoLink removed your 2022 Toyota Corolla listing. No bookings were affected.',
    ]);
  });
});
