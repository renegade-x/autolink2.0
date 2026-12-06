/**
 * Test database access and row factories. Factories insert valid rows with
 * sensible defaults; pass overrides to test one rule at a time.
 */
import { daysInclusive } from '@autolink/shared';
import { Client } from 'pg';

/** @returns {Promise<import('pg').Client>} connected client; call end() when done */
export async function connectTestDb() {
  const client = new Client({ connectionString: process.env.TEST_DATABASE_URL });
  await client.connect();
  return client;
}

let sequence = 0;
const next = () => {
  sequence += 1;
  return sequence;
};

/**
 * INSERT ... RETURNING * for one row. Table and column names are test constants.
 * @param {import('pg').ClientBase} db
 * @param {string} table
 * @param {Record<string, unknown>} values
 */
export async function insertOne(db, table, values) {
  const columns = Object.keys(values);
  const params = columns.map((_, i) => `$${i + 1}`).join(', ');
  const { rows } = await db.query(
    `INSERT INTO ${table} (${columns.map((c) => `"${c}"`).join(', ')}) VALUES (${params}) RETURNING *`,
    Object.values(values),
  );
  return rows[0];
}

export function insertUser(db, overrides = {}) {
  const n = next();
  return insertOne(db, 'users', {
    email: `user${n}@mail.test`,
    password_hash: 'not-a-real-hash',
    full_name: 'Test User',
    role: 'customer',
    ...overrides,
  });
}

export async function insertDealership(db, overrides = {}) {
  const owner = overrides.user_id ? null : await insertUser(db, { role: 'dealer' });
  return insertOne(db, 'dealerships', {
    user_id: owner?.id,
    business_name: 'Test Rentals',
    address_line: '1 Test Road',
    area: 'Gulberg',
    city: 'Lahore',
    phone: '+924200000000',
    opening_hours: 'Daily 9:00-18:00',
    ...overrides,
  });
}

/** A complete, active listing (self-drive, Rs 10,000/day) unless overridden. */
export async function insertVehicle(db, overrides = {}) {
  const dealershipId = overrides.dealership_id ?? (await insertDealership(db)).id;
  return insertOne(db, 'vehicles', {
    make: 'Toyota',
    model: 'Corolla',
    year: 2022,
    category: 'sedan',
    transmission: 'automatic',
    fuel: 'petrol',
    seats: 5,
    bags: 3,
    city: 'Lahore',
    pickup_area: 'Gulberg',
    price_per_day: 10000,
    driver_option: 'self',
    deposit_amount: 50000,
    km_per_day: 200,
    extra_km_fee: 20,
    status: 'active',
    ...overrides,
    dealership_id: dealershipId,
  });
}

/**
 * A consistent self-drive booking (no discount) for the given vehicle row.
 * @param {import('pg').ClientBase} db
 * @param {{ id: string, dealership_id: string }} vehicle
 * @param {Record<string, unknown>} overrides start_date and end_date at least
 */
export async function insertBooking(db, vehicle, overrides) {
  const customerId = overrides.customer_id ?? (await insertUser(db)).id;
  const start = overrides.start_date;
  const end = overrides.end_date;
  const days = daysInclusive(start, end);
  const rate = 10000;
  return insertOne(db, 'bookings', {
    reference: `AL-T${String(next()).padStart(5, '0')}`,
    vehicle_id: vehicle.id,
    dealership_id: vehicle.dealership_id,
    days,
    status: 'pending',
    payment_method: 'cash',
    daily_rate: rate,
    car_subtotal: rate * days,
    total: rate * days,
    deposit_amount: 50000,
    km_per_day: 200,
    extra_km_fee: 20,
    idempotency_key: crypto.randomUUID(),
    ...overrides,
    customer_id: customerId,
  });
}

/**
 * A photo row (no file on disk; enough for publish checks and fleet covers).
 * @param {import('pg').ClientBase} db
 * @param {string} vehicleId
 * @param {Record<string, unknown>} [overrides]
 */
export function insertVehicleImage(db, vehicleId, overrides = {}) {
  const n = next();
  return insertOne(db, 'vehicle_images', {
    vehicle_id: vehicleId,
    position: 0,
    is_cover: true,
    key_400: `vehicles/${vehicleId}/img${n}-400.webp`,
    key_800: `vehicles/${vehicleId}/img${n}-800.webp`,
    key_1600: `vehicles/${vehicleId}/img${n}-1600.webp`,
    width: 1600,
    height: 1200,
    ...overrides,
  });
}

/** Payment status a booking in this status normally has (PRD 5.9). */
const PAYMENT_FOR_STATUS = {
  card: {
    pending: 'authorised',
    confirmed: 'paid',
    active: 'paid',
    completed: 'paid',
    declined: 'refunded',
    cancelled: 'refunded',
    expired: 'refunded',
  },
  cash: {
    pending: 'due_at_pickup',
    confirmed: 'due_at_pickup',
    active: 'paid',
    completed: 'paid',
    declined: 'void',
    cancelled: 'void',
    expired: 'void',
  },
};

/**
 * The payment row for a booking row, consistent with its method and status.
 * @param {import('pg').ClientBase} db
 * @param {Record<string, any>} booking a row from insertBooking
 * @param {Record<string, unknown>} [overrides]
 */
export function insertPayment(db, booking, overrides = {}) {
  const method = booking.payment_method;
  return insertOne(db, 'payments', {
    booking_id: booking.id,
    method,
    amount: booking.total,
    status: PAYMENT_FOR_STATUS[method][booking.status],
    card_last4: method === 'card' ? '4242' : null,
    reference: `PAY-T${String(next()).padStart(9, '0')}`,
    ...overrides,
  });
}
