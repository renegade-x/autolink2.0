import { randomUUID } from 'node:crypto';

import { addDaysToDate, DOMAIN_EVENTS, todayInKarachi } from '@autolink/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../../src/app.js';
import { truncateAllTables } from '../../src/db/migrate.js';
import { closePool } from '../../src/db/pool.js';
import { withTransaction } from '../../src/db/tx.js';
import { runExpiryJob } from '../../src/jobs/expireRequests.js';
import { events } from '../../src/lib/events.js';
import { agentFor, signedInAgent } from '../helpers/api.js';
import {
  connectTestDb,
  insertBooking,
  insertDealership,
  insertOne,
  insertPayment,
  insertVehicle,
} from '../helpers/db.js';

const app = createApp();
/** @type {import('pg').Client} */
let db;

const HOUR = 60 * 60 * 1000;
const day = (n) => addDaysToDate(todayInKarachi(), n);
const REASON = 'The car needs an urgent repair.';

/** A signed-in dealer (with a dealership and one car) and a signed-in customer. */
async function parties() {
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
  const customer = await signedInAgent(app, db, { role: 'customer', full_name: 'Ayesha Malik' });
  return { dealer, customer, dealership, car };
}

/** A booking of the parties' car with its payment. */
async function bookingFor(p, { status = 'pending', start = day(10), columns = {} } = {}) {
  const booking = await insertBooking(db, p.car, {
    customer_id: p.customer.user.id,
    status,
    start_date: start,
    end_date: addDaysToDate(start, 2),
    ...columns,
  });
  await insertPayment(db, booking);
  return booking;
}

const allNotifications = async () =>
  (await db.query('SELECT user_id, type, title, body, link FROM notifications ORDER BY created_at'))
    .rows;

const move = (agent, booking, body) => agent.post(`/api/bookings/${booking.id}/status`).send(body);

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

describe('notifications from booking events (PRD 5.13)', () => {
  it.each([
    [false, 'booking.requested', 'New booking request', '/dealer/requests'],
    [true, 'booking.confirmed', 'New instant booking', null],
  ])('tells the dealer about a new booking (instant %s)', async (instant, type, title, link) => {
    const p = await parties();
    await db.query('UPDATE vehicles SET instant_book = $1 WHERE id = $2', [instant, p.car.id]);
    const res = await p.customer.agent
      .post('/api/bookings')
      .set('Idempotency-Key', randomUUID())
      .send({ vehicleId: p.car.id, from: day(5), to: day(7), paymentMethod: 'cash' })
      .expect(201);

    const rows = await allNotifications();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      user_id: p.dealer.user.id,
      type,
      title,
      link: link ?? `/dealer/bookings/${res.body.booking.id}`,
    });
    expect(rows[0].body).toMatch(/^Ayesha Malik (requested|booked) the 2023 Honda Civic for /);
  });

  it.each([
    ['dealer accepts', 'pending', 'dealer', { to: 'confirmed' }, 'customer', 'booking.confirmed'],
    [
      'dealer declines',
      'pending',
      'dealer',
      { to: 'declined', reason: REASON },
      'customer',
      'booking.declined',
    ],
    [
      'customer cancels',
      'confirmed',
      'customer',
      { to: 'cancelled' },
      'dealer',
      'booking.cancelled',
    ],
    [
      'dealer cancels',
      'confirmed',
      'dealer',
      { to: 'cancelled', reason: REASON },
      'customer',
      'booking.cancelled',
    ],
    [
      'dealer marks picked up',
      'confirmed',
      'dealer',
      { to: 'active', odometer: 1000 },
      'customer',
      'booking.started',
    ],
    [
      'dealer marks returned',
      'active',
      'dealer',
      { to: 'completed', odometer: 1200 },
      'customer',
      'booking.completed',
    ],
  ])('%s: one notification for the %s', async (_name, from, actor, body, recipient, type) => {
    const p = await parties();
    const booking = await bookingFor(p, {
      status: from,
      start: from === 'confirmed' && body.to === 'active' ? day(0) : day(10),
      columns: from === 'active' ? { start_odometer: 1000 } : {},
    });
    await move(p[actor].agent, booking, body).expect(200);

    const rows = await allNotifications();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ user_id: p[recipient].user.id, type });
    expect(rows[0].link).toBe(
      recipient === 'dealer' ? `/dealer/bookings/${booking.id}` : `/bookings/${booking.id}`,
    );
  });

  it('names the dealership when it accepts', async () => {
    const p = await parties();
    const booking = await bookingFor(p);
    await move(p.dealer.agent, booking, { to: 'confirmed' }).expect(200);
    const [row] = await allNotifications();
    expect(row.title).toBe('Booking confirmed');
    expect(row.body).toMatch(/^Prestige Rentals accepted your request for the 2023 Honda Civic, /);
  });

  it('tells the customer when the job expires a request, and the dealer 2 hours before', async () => {
    const p = await parties();
    const old = await bookingFor(p, { columns: { created_at: new Date(Date.now() - 25 * HOUR) } });
    // Just crossed the 22-hour warning age inside the job's 5-minute window.
    await bookingFor(p, {
      start: day(20),
      columns: { created_at: new Date(Date.now() - 22 * HOUR - 60_000) },
    });
    await runExpiryJob();

    const rows = await allNotifications();
    expect(rows.map((r) => [r.type, r.user_id])).toEqual(
      expect.arrayContaining([
        ['booking.expired', p.customer.user.id],
        ['booking.expiring', p.dealer.user.id],
      ]),
    );
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.type === 'booking.expired').link).toBe(`/bookings/${old.id}`);
    expect(rows.find((r) => r.type === 'booking.expiring')).toMatchObject({
      title: 'Request expiring soon',
      link: '/dealer/requests',
    });
  });

  it('leaves no notification when the event’s transaction rolls back', async () => {
    const p = await parties();
    const booking = await bookingFor(p);
    const inside = [];
    await expect(
      withTransaction(async (client) => {
        await events.emit(
          DOMAIN_EVENTS.BOOKING_CONFIRMED,
          { bookingId: booking.id, from: 'pending', to: 'confirmed', actor: 'dealer' },
          client,
        );
        inside.push((await client.query('SELECT count(*)::int AS n FROM notifications')).rows[0].n);
        throw new Error('Something later in the transaction failed.');
      }),
    ).rejects.toThrow('Something later');
    expect(inside).toEqual([1]);
    expect(await allNotifications()).toEqual([]);
  });

  it('rolls the status change back when the notification cannot be written', async () => {
    const p = await parties();
    const booking = await bookingFor(p);
    // A trigger that rejects every notification stands in for a failing insert.
    await db.query(`
      CREATE FUNCTION reject_notification() RETURNS trigger LANGUAGE plpgsql AS
        $$ BEGIN RAISE EXCEPTION 'notifications are down'; END $$;
      CREATE TRIGGER reject_notification BEFORE INSERT ON notifications
        FOR EACH ROW EXECUTE FUNCTION reject_notification();`);
    try {
      await move(p.dealer.agent, booking, { to: 'confirmed' }).expect(500);
    } finally {
      await db.query(`
        DROP TRIGGER reject_notification ON notifications;
        DROP FUNCTION reject_notification();`);
    }
    const { rows } = await db.query('SELECT status FROM bookings WHERE id = $1', [booking.id]);
    expect(rows[0].status).toBe('pending');
  });
});

describe('notifications API', () => {
  /** n notifications for a user, the newest last; every other one read. */
  async function inbox(userId, n) {
    const rows = [];
    for (let i = 0; i < n; i += 1) {
      rows.push(
        await insertOne(db, 'notifications', {
          user_id: userId,
          type: 'booking.confirmed',
          title: `Note ${i}`,
          body: 'Body.',
          link: '/bookings',
          read_at: i % 2 === 0 ? null : new Date(),
          created_at: new Date(Date.now() - (n - i) * 60_000),
        }),
      );
    }
    return rows;
  }

  it('lists only the user’s own notifications, newest first, with counts', async () => {
    const me = await signedInAgent(app, db, { role: 'customer' });
    const other = await signedInAgent(app, db, { role: 'dealer' });
    await inbox(me.user.id, 5);
    await inbox(other.user.id, 3);

    const page1 = await me.agent.get('/api/notifications?pageSize=2').expect(200);
    expect(page1.body).toMatchObject({ page: 1, pageSize: 2, total: 5, unread: 3 });
    expect(page1.body.items.map((n) => n.title)).toEqual(['Note 4', 'Note 3']);
    expect(page1.body.items[0]).toEqual({
      id: expect.any(String),
      type: 'booking.confirmed',
      title: 'Note 4',
      body: 'Body.',
      link: '/bookings',
      readAt: null,
      createdAt: expect.any(String),
    });
    const page3 = await me.agent.get('/api/notifications?pageSize=2&page=3').expect(200);
    expect(page3.body.items.map((n) => n.title)).toEqual(['Note 0']);

    const count = await me.agent.get('/api/notifications/unread-count').expect(200);
    expect(count.body).toEqual({ count: 3 });
  });

  it('marks one read (only the owner can), then all', async () => {
    const me = await signedInAgent(app, db, { role: 'customer' });
    const other = await signedInAgent(app, db, { role: 'customer' });
    const [first] = await inbox(me.user.id, 3);

    await other.agent.post(`/api/notifications/${first.id}/read`).expect(404);
    const res = await me.agent.post(`/api/notifications/${first.id}/read`).expect(200);
    expect(res.body.notification).toMatchObject({ id: first.id, readAt: expect.any(String) });
    // Reading again keeps the first read time.
    const again = await me.agent.post(`/api/notifications/${first.id}/read`).expect(200);
    expect(again.body.notification.readAt).toBe(res.body.notification.readAt);

    await me.agent.post(`/api/notifications/${randomUUID()}/read`).expect(404);
    await me.agent.post('/api/notifications/not-a-uuid/read').expect(404);

    expect((await me.agent.post('/api/notifications/read-all').expect(200)).body).toEqual({
      updated: 1,
    });
    expect((await me.agent.get('/api/notifications/unread-count')).body).toEqual({ count: 0 });
  });

  it('needs a session and valid paging', async () => {
    const guest = agentFor(app);
    await guest.get('/api/notifications').expect(401);
    await guest.get('/api/notifications/unread-count').expect(401);
    await guest.post('/api/notifications/read-all').expect(401);
    const me = await signedInAgent(app, db, { role: 'admin' });
    await me.agent.get('/api/notifications?pageSize=49').expect(422);
    await me.agent.get('/api/notifications?page=0').expect(422);
    await me.agent.get('/api/notifications').expect(200);
  });
});
