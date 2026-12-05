/**
 * The database is the last line of defence (CLAUDE.md 3): these tests prove the
 * constraints reject bad data even if application code gets it wrong.
 */
import {
  BOOKING_STATUS_VALUES,
  FEATURE_GROUPS,
  FUEL_TYPES,
  PAYMENT_METHOD_VALUES,
  PAYMENT_STATUS_VALUES,
  ROLE_VALUES,
  TRANSMISSIONS,
  USER_STATUSES,
  VEHICLE_CATEGORIES,
  VEHICLE_STATUS_VALUES,
  DRIVER_OPTION_VALUES,
} from '@autolink/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { truncateAllTables } from '../../src/db/migrate.js';
import {
  connectTestDb,
  insertBooking,
  insertDealership,
  insertOne,
  insertUser,
  insertVehicle,
} from '../helpers/db.js';

/** @type {import('pg').Client} */
let db;

beforeAll(async () => {
  db = await connectTestDb();
});
afterAll(async () => {
  await db.end();
});
beforeEach(async () => {
  await truncateAllTables(db);
});

/** Asserts the promise fails with this PostgreSQL error code (and constraint, if given). */
async function expectPgError(promise, code, constraint) {
  const error = await promise.then(
    () => null,
    (e) => e,
  );
  expect(error, `expected PostgreSQL error ${code}`).not.toBeNull();
  expect(error.code).toBe(code);
  if (constraint) expect(error.constraint).toBe(constraint);
}

const OVERLAP = '23P01';
const CHECK = '23514';
const UNIQUE = '23505';
const FOREIGN_KEY = '23503';

describe('enums match @autolink/shared', () => {
  it.each([
    ['user_role', ROLE_VALUES],
    ['user_status', USER_STATUSES],
    ['vehicle_category', VEHICLE_CATEGORIES],
    ['transmission', TRANSMISSIONS],
    ['fuel_type', FUEL_TYPES],
    ['driver_option', DRIVER_OPTION_VALUES],
    ['vehicle_status', VEHICLE_STATUS_VALUES],
    ['booking_status', BOOKING_STATUS_VALUES],
    ['payment_method', PAYMENT_METHOD_VALUES],
    ['payment_status', PAYMENT_STATUS_VALUES],
    ['feature_group', FEATURE_GROUPS],
  ])('%s', async (type, values) => {
    const { rows } = await db.query(
      `SELECT e.enumlabel FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
       WHERE t.typname = $1 ORDER BY e.enumsortorder`,
      [type],
    );
    expect(rows.map((r) => r.enumlabel)).toEqual([...values]);
  });
});

describe('bookings: no double booking', () => {
  let vehicle;
  beforeEach(async () => {
    vehicle = await insertVehicle(db);
    await insertBooking(db, vehicle, { start_date: '2027-01-10', end_date: '2027-01-12' });
  });

  it('rejects an overlapping booking for the same car', async () => {
    await expectPgError(
      insertBooking(db, vehicle, { start_date: '2027-01-11', end_date: '2027-01-14' }),
      OVERLAP,
      'bookings_no_overlap',
    );
  });

  it('rejects same-day handover (return on the 12th, next pickup on the 12th)', async () => {
    await expectPgError(
      insertBooking(db, vehicle, { start_date: '2027-01-12', end_date: '2027-01-13' }),
      OVERLAP,
    );
  });

  it('allows the next booking from the following day', async () => {
    await insertBooking(db, vehicle, { start_date: '2027-01-13', end_date: '2027-01-14' });
  });

  it.each(['confirmed', 'active'])('a %s booking also holds the dates', async (status) => {
    const other = await insertVehicle(db);
    await insertBooking(db, other, {
      start_date: '2027-02-01',
      end_date: '2027-02-03',
      status,
      start_odometer: status === 'active' ? 1000 : null,
    });
    await expectPgError(
      insertBooking(db, other, { start_date: '2027-02-03', end_date: '2027-02-04' }),
      OVERLAP,
    );
  });

  it.each([
    ['declined', { decline_reason: 'Car is in the workshop.' }],
    ['cancelled', { cancelled_by: 'customer' }],
    ['expired', {}],
  ])('a %s booking does not hold the dates', async (status, extra) => {
    const other = await insertVehicle(db);
    await insertBooking(db, other, {
      start_date: '2027-03-01',
      end_date: '2027-03-03',
      status,
      ...extra,
    });
    await insertBooking(db, other, { start_date: '2027-03-01', end_date: '2027-03-03' });
  });

  it('allows the same dates on a different car', async () => {
    const other = await insertVehicle(db);
    await insertBooking(db, other, { start_date: '2027-01-10', end_date: '2027-01-12' });
  });
});

describe('bookings: snapshot integrity', () => {
  let vehicle;
  beforeEach(async () => {
    vehicle = await insertVehicle(db);
  });

  it('rejects a day count that does not match the dates', async () => {
    await expectPgError(
      insertBooking(db, vehicle, { start_date: '2027-01-10', end_date: '2027-01-12', days: 2 }),
      CHECK,
      'bookings_days_match',
    );
  });

  it('rejects more than 30 days', async () => {
    await expectPgError(
      insertBooking(db, vehicle, { start_date: '2027-01-01', end_date: '2027-01-31' }),
      CHECK,
    );
  });

  it('rejects a total that does not add up', async () => {
    await expectPgError(
      insertBooking(db, vehicle, { start_date: '2027-01-10', end_date: '2027-01-10', total: 9999 }),
      CHECK,
      'bookings_price_math',
    );
  });

  it('rejects a booking whose dealership does not own the car', async () => {
    const otherDealership = await insertDealership(db);
    await expectPgError(
      insertBooking(
        db,
        { id: vehicle.id, dealership_id: otherDealership.id },
        {
          start_date: '2027-01-10',
          end_date: '2027-01-10',
        },
      ),
      FOREIGN_KEY,
      'bookings_vehicle_dealership_fkey',
    );
  });

  it('rejects reusing an idempotency key for the same customer only', async () => {
    const customer = await insertUser(db);
    const key = crypto.randomUUID();
    const base = { customer_id: customer.id, idempotency_key: key };
    await insertBooking(db, vehicle, { ...base, start_date: '2027-01-10', end_date: '2027-01-10' });
    await expectPgError(
      insertBooking(db, vehicle, { ...base, start_date: '2027-02-10', end_date: '2027-02-10' }),
      UNIQUE,
      'bookings_customer_idempotency_key',
    );
    await insertBooking(db, vehicle, {
      idempotency_key: key,
      start_date: '2027-03-10',
      end_date: '2027-03-10',
    });
  });

  it('requires who cancelled exactly when cancelled', async () => {
    await expectPgError(
      insertBooking(db, vehicle, {
        start_date: '2027-01-10',
        end_date: '2027-01-10',
        status: 'cancelled',
      }),
      CHECK,
      'bookings_cancelled_by_matches_status',
    );
  });
});

describe('availability blocks', () => {
  it('rejects overlapping blackouts on the same car and allows the next day', async () => {
    const vehicle = await insertVehicle(db);
    const block = { vehicle_id: vehicle.id, start_date: '2027-04-01', end_date: '2027-04-05' };
    await insertOne(db, 'availability_blocks', block);
    await expectPgError(
      insertOne(db, 'availability_blocks', {
        ...block,
        start_date: '2027-04-05',
        end_date: '2027-04-07',
      }),
      OVERLAP,
      'availability_blocks_no_overlap',
    );
    await insertOne(db, 'availability_blocks', {
      ...block,
      start_date: '2027-04-06',
      end_date: '2027-04-07',
    });
  });

  it('rejects a blackout longer than 90 days', async () => {
    const vehicle = await insertVehicle(db);
    await expectPgError(
      insertOne(db, 'availability_blocks', {
        vehicle_id: vehicle.id,
        start_date: '2027-01-01',
        end_date: '2027-04-01',
      }),
      CHECK,
      'availability_blocks_length',
    );
  });
});

describe('reviews', () => {
  async function completedBooking() {
    const vehicle = await insertVehicle(db);
    const booking = await insertBooking(db, vehicle, {
      start_date: '2026-11-01',
      end_date: '2026-11-02',
      status: 'completed',
      start_odometer: 1000,
      end_odometer: 1300,
      extra_km_charge: 0,
    });
    return { vehicle, booking };
  }

  const review = ({ vehicle, booking }, scores = {}) => ({
    booking_id: booking.id,
    vehicle_id: vehicle.id,
    dealership_id: vehicle.dealership_id,
    customer_id: booking.customer_id,
    rating: 5,
    cleanliness: 5,
    condition: 4,
    communication: 5,
    value: 4,
    ...scores,
  });

  it.each([[{ rating: 6 }], [{ rating: 0 }], [{ cleanliness: 6 }], [{ value: 0 }]])(
    'rejects scores outside 1-5: %o',
    async (scores) => {
      const trip = await completedBooking();
      await expectPgError(
        insertOne(db, 'reviews', review(trip, scores)),
        CHECK,
        'reviews_scores_range',
      );
    },
  );

  it('allows one review per booking', async () => {
    const trip = await completedBooking();
    await insertOne(db, 'reviews', review(trip));
    await expectPgError(insertOne(db, 'reviews', review(trip)), UNIQUE, 'reviews_booking_id_key');
  });
});

describe('users', () => {
  it('rejects the same email in a different case', async () => {
    await insertUser(db, { email: 'ayesha@mail.test' });
    await expectPgError(insertUser(db, { email: 'Ayesha@Mail.TEST' }), UNIQUE, 'users_email_key');
  });

  it('rejects a malformed phone', async () => {
    await expectPgError(insertUser(db, { phone: '0300 1234567' }), CHECK, 'users_phone_format');
  });

  it('updates updated_at on change', async () => {
    const user = await insertUser(db);
    await db.query(`UPDATE users SET updated_at = now() - interval '1 day' WHERE id = $1`, [
      user.id,
    ]);
    const { rows } = await db.query(
      `UPDATE users SET full_name = 'New Name' WHERE id = $1 RETURNING updated_at`,
      [user.id],
    );
    expect(Date.now() - rows[0].updated_at.getTime()).toBeLessThan(60_000);
  });
});

describe('vehicles', () => {
  it('lets a draft be incomplete but not an active listing', async () => {
    const dealership = await insertDealership(db);
    const draft = await insertOne(db, 'vehicles', { dealership_id: dealership.id, make: 'Honda' });
    expect(draft.status).toBe('draft');
    await expectPgError(
      db.query(`UPDATE vehicles SET status = 'active' WHERE id = $1`, [draft.id]),
      CHECK,
      'vehicles_complete_unless_draft',
    );
  });

  it('requires a driver fee when a driver is offered', async () => {
    await expectPgError(
      insertVehicle(db, { driver_option: 'both', driver_fee_per_day: null }),
      CHECK,
      'vehicles_driver_fee_required',
    );
  });

  it.each([
    ['price_per_day', 999],
    ['price_per_day', 500001],
    ['seats', 10],
    ['km_per_day', 49],
    ['weekly_discount_pct', 51],
  ])('rejects %s = %s', async (column, value) => {
    await expectPgError(insertVehicle(db, { [column]: value }), CHECK);
  });

  it('allows one cover photo per car', async () => {
    const vehicle = await insertVehicle(db);
    const photo = (position, isCover) => ({
      vehicle_id: vehicle.id,
      position,
      is_cover: isCover,
      key_400: 'a',
      key_800: 'b',
      key_1600: 'c',
      width: 1600,
      height: 1200,
    });
    await insertOne(db, 'vehicle_images', photo(0, true));
    await insertOne(db, 'vehicle_images', photo(1, false));
    await expectPgError(
      insertOne(db, 'vehicle_images', photo(2, true)),
      UNIQUE,
      'vehicle_images_one_cover_idx',
    );
  });
});
