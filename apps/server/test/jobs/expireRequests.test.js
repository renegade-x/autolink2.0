import { addDaysToDate, DOMAIN_EVENTS, todayInKarachi } from '@autolink/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { truncateAllTables } from '../../src/db/migrate.js';
import { closePool } from '../../src/db/pool.js';
import { EXPIRY_LOCK_KEY, runExpiryJob } from '../../src/jobs/expireRequests.js';
import { events } from '../../src/lib/events.js';
import { connectTestDb, insertBooking, insertPayment, insertVehicle } from '../helpers/db.js';

/** @type {import('pg').Client} */
let db;
const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;
const day = (n) => addDaysToDate(todayInKarachi(), n);

/** A request (or other status) made `ageMs` ago, with its payment. */
async function requestAged(ageMs, { status = 'pending', method = 'card', start = day(10) } = {}) {
  const car = await insertVehicle(db);
  const booking = await insertBooking(db, car, {
    status,
    start_date: start,
    end_date: start,
    payment_method: method,
    created_at: new Date(Date.now() - ageMs),
  });
  await insertPayment(db, booking);
  return booking;
}

const statusOf = async (booking) =>
  (
    await db.query(
      `SELECT b.status, p.status AS payment FROM bookings b JOIN payments p ON p.booking_id = b.id
       WHERE b.id = $1`,
      [booking.id],
    )
  ).rows[0];

const warned = [];
events.onInTx(DOMAIN_EVENTS.BOOKING_EXPIRING, (payload) => warned.push(payload.bookingId));

beforeAll(async () => {
  db = await connectTestDb();
});
beforeEach(async () => {
  await truncateAllTables(db);
  warned.length = 0;
});
afterAll(async () => {
  await db.end();
  await closePool();
});

describe('request expiry job', () => {
  it('expires only requests older than 24 hours, refunding cards and voiding cash', async () => {
    const card = await requestAged(25 * HOUR);
    const cash = await requestAged(24 * HOUR + MINUTE, { method: 'cash' });
    const fresh = await requestAged(23 * HOUR);
    const confirmed = await requestAged(30 * HOUR, { status: 'confirmed', start: day(20) });

    expect(await runExpiryJob()).toMatchObject({ expired: 2 });
    expect(await statusOf(card)).toEqual({ status: 'expired', payment: 'refunded' });
    expect(await statusOf(cash)).toEqual({ status: 'expired', payment: 'void' });
    expect(await statusOf(fresh)).toEqual({ status: 'pending', payment: 'authorised' });
    expect((await statusOf(confirmed)).status).toBe('confirmed');

    const { rows } = await db.query(
      `SELECT booking_id, from_status, to_status, actor_role, actor_id FROM booking_events`,
    );
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row).toMatchObject({
        from_status: 'pending',
        to_status: 'expired',
        actor_role: 'system',
        actor_id: null,
      });
    }
  });

  it('two instances at once never process a request twice', async () => {
    const requests = [];
    for (let i = 0; i < 5; i += 1)
      requests.push(await requestAged(25 * HOUR, { start: day(i * 2 + 1) }));
    const runs = await Promise.all([runExpiryJob(), runExpiryJob(), runExpiryJob()]);
    const expired = runs.reduce((sum, run) => sum + (run?.expired ?? 0), 0);
    expect(expired).toBe(5);
    const { rows } = await db.query(
      `SELECT booking_id, count(*)::int AS n FROM booking_events GROUP BY booking_id`,
    );
    expect(rows).toHaveLength(5);
    expect(rows.every((row) => row.n === 1)).toBe(true);
  });

  it('skips the run while another instance holds the lock', async () => {
    await requestAged(25 * HOUR);
    await db.query('SELECT pg_advisory_lock($1)', [EXPIRY_LOCK_KEY]);
    try {
      expect(await runExpiryJob()).toBeNull();
    } finally {
      await db.query('SELECT pg_advisory_unlock($1)', [EXPIRY_LOCK_KEY]);
    }
    expect(await runExpiryJob()).toMatchObject({ expired: 1 });
  });

  it('warns once about requests that crossed 22 hours in the last 5 minutes', async () => {
    const due = await requestAged(22 * HOUR + 2 * MINUTE);
    await requestAged(22 * HOUR - MINUTE);
    await requestAged(22 * HOUR + 6 * MINUTE);
    expect(await runExpiryJob()).toEqual({ expired: 0, warned: 1 });
    expect(warned).toEqual([due.id]);
  });
});
