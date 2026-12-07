/**
 * Load data set for performance work (PRD 7: 10,000 cars and 50,000 bookings).
 * Runs after the demo seed and builds the extra rows in SQL from the demo rows,
 * which is far faster than building them in JavaScript. Deterministic apart from
 * generated ids. Every generated row satisfies the schema's constraints.
 */

/** Sizes of the load data set (totals include the demo seed). */
export const LOAD_SIZES = Object.freeze({
  dealerships: 100,
  customers: 1000,
  vehicles: 10_000,
  bookings: 50_000,
  /** Days of history before today that bookings start from. */
  historyDays: 300,
});

const CITIES = ['Lahore', 'Karachi', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Multan', 'Peshawar'];

const DEALER_USERS_SQL = `
  INSERT INTO users (email, password_hash, full_name, role, created_at)
  SELECT format('load.dealer%s@autolink.test', g),
    (SELECT password_hash FROM users WHERE role = 'dealer' ORDER BY email LIMIT 1),
    format('Fleet Partner %s', g), 'dealer', now() - interval '400 days'
  FROM generate_series(1, $1::int) g`;

const DEALERSHIPS_SQL = `
  INSERT INTO dealerships (user_id, business_name, address_line, area, city, phone,
    opening_hours, about, created_at)
  SELECT u.id, format('Fleet Partner %s Rentals', u.n), format('%s Main Boulevard', u.n),
    'City Centre', ($1::text[])[1 + u.n % array_length($1::text[], 1)],
    '+9242' || lpad(u.n::text, 7, '0'), 'Daily 9:00-21:00',
    'Self-drive and chauffeured cars for city trips and long drives.', u.created_at
  FROM (SELECT id, created_at, substring(email FROM 'load\\.dealer(\\d+)@')::int AS n
        FROM users WHERE email LIKE 'load.dealer%') u`;

const CUSTOMERS_SQL = `
  INSERT INTO users (email, password_hash, full_name, role, created_at)
  SELECT format('load.customer%s@mail.test', g),
    (SELECT password_hash FROM users WHERE role = 'customer' ORDER BY email LIMIT 1),
    format('Load Customer %s', g), 'customer', now() - interval '200 days'
  FROM generate_series(1, $1::int) g`;

/**
 * One row per new car: its id, the demo car it copies and its dealership.
 * Status: 1 in 50 paused, 1 in 97 archived, the rest live.
 */
const VEHICLE_MAP_SQL = `
  CREATE TEMP TABLE load_vehicles ON COMMIT DROP AS
  WITH t AS (
    SELECT row_number() OVER (ORDER BY id) - 1 AS i, id FROM vehicles WHERE status <> 'draft'
  ), d AS (
    SELECT row_number() OVER (ORDER BY id) - 1 AS i, id, city, area
    FROM dealerships WHERE business_name LIKE 'Fleet Partner %'
  )
  SELECT gen_random_uuid() AS id, g, t.id AS template_id, d.id AS dealership_id,
    d.city, d.area,
    CASE WHEN g % 97 = 0 THEN 'archived' WHEN g % 50 = 0 THEN 'paused' ELSE 'active' END
      ::vehicle_status AS status
  FROM generate_series(1, $1::int) g
  JOIN t ON t.i = g % (SELECT count(*) FROM t)
  JOIN d ON d.i = g % (SELECT count(*) FROM d);`;

const VEHICLES_SQL = `
  INSERT INTO vehicles (id, dealership_id, make, model, variant, year, category, transmission,
    fuel, seats, bags, description, city, pickup_area, price_per_day, driver_option,
    driver_fee_per_day, weekly_discount_pct, monthly_discount_pct, deposit_amount, km_per_day,
    extra_km_fee, instant_book, status, created_at)
  SELECT m.id, m.dealership_id, t.make, t.model, t.variant, t.year, t.category, t.transmission,
    t.fuel, t.seats, t.bags, t.description, m.city, m.area,
    greatest(1000, round(t.price_per_day * (0.8 + (m.g % 9) * 0.05) / 500) * 500)::int,
    t.driver_option, t.driver_fee_per_day, t.weekly_discount_pct, t.monthly_discount_pct,
    t.deposit_amount, t.km_per_day, t.extra_km_fee, m.g % 2 = 0, m.status,
    now() - (m.g % 365) * interval '1 day'
  FROM load_vehicles m JOIN vehicles t ON t.id = m.template_id;

  INSERT INTO vehicle_images (vehicle_id, position, is_cover, key_400, key_800, key_1600,
    width, height)
  SELECT m.id, i.position, i.is_cover, i.key_400, i.key_800, i.key_1600, i.width, i.height
  FROM load_vehicles m JOIN vehicle_images i ON i.vehicle_id = m.template_id;

  INSERT INTO vehicle_features (vehicle_id, feature_id)
  SELECT m.id, f.feature_id FROM load_vehicles m
  JOIN vehicle_features f ON f.vehicle_id = m.template_id;

  INSERT INTO vehicle_rules (vehicle_id, rule_key, custom_text, fine_amount)
  SELECT m.id, r.rule_key, r.custom_text, r.fine_amount FROM load_vehicles m
  JOIN vehicle_rules r ON r.vehicle_id = m.template_id;`;

/**
 * $1 today (Karachi), $2 bookings per car, $3 days between a car's bookings,
 * $4 how many to insert, $5 history days. Bookings of one car never overlap:
 * each starts $3 days after the last and lasts at most 7 days. Past trips are
 * completed (1 in 10 cancelled), one running over today is active, future ones
 * are confirmed or (1 in 3) pending, asked 2 hours ago so the expiry job leaves them.
 */
const BOOKING_PLAN_SQL = `
  CREATE TEMP TABLE load_bookings ON COMMIT DROP AS
  WITH c AS (
    SELECT row_number() OVER (ORDER BY email) - 1 AS i, id
    FROM users WHERE email LIKE 'load.customer%'
  ), slots AS (
    SELECT m.id AS vehicle_id, m.dealership_id, m.g, k,
      $1::date - $5::int + k * $3::int + m.g % 15 AS start_date,
      1 + (m.g + k) % 7 AS days
    FROM load_vehicles m CROSS JOIN generate_series(0, $2::int - 1) k
    WHERE m.status <> 'archived'
    ORDER BY m.g, k
    LIMIT $4::int
  )
  SELECT gen_random_uuid() AS id, row_number() OVER (ORDER BY s.g, s.k) AS n, s.*,
    s.start_date + s.days - 1 AS end_date,
    (SELECT id FROM c WHERE c.i = (s.g * 7 + s.k) % (SELECT count(*) FROM c)) AS customer_id,
    CASE
      WHEN s.start_date + s.days - 1 < $1::date
        THEN CASE WHEN (s.g + s.k) % 10 = 0 THEN 'cancelled' ELSE 'completed' END
      WHEN s.start_date <= $1::date THEN 'active'
      WHEN (s.g + s.k) % 3 = 0 THEN 'pending'
      ELSE 'confirmed'
    END::booking_status AS status,
    CASE WHEN (s.g + s.k) % 2 = 0 THEN 'card' ELSE 'cash' END::payment_method AS method
  FROM slots s`;

/** Bookings, payments and status events for every planned booking. */
const BOOKINGS_SQL = `
  INSERT INTO bookings (id, reference, vehicle_id, customer_id, dealership_id, start_date,
    end_date, days, status, payment_method, daily_rate, car_subtotal, total, deposit_amount,
    km_per_day, extra_km_fee, start_odometer, end_odometer, extra_km_charge, cancelled_by,
    idempotency_key, created_at, responded_at)
  SELECT b.id, 'AL-0' || lpad(upper(to_hex(b.n)), 5, '0'), b.vehicle_id, b.customer_id,
    b.dealership_id, b.start_date, b.end_date, b.days, b.status, b.method, v.price_per_day,
    v.price_per_day * b.days, v.price_per_day * b.days, v.deposit_amount, v.km_per_day,
    v.extra_km_fee,
    CASE WHEN b.status IN ('active', 'completed') THEN 30000 + b.g * 10 END,
    CASE WHEN b.status = 'completed' THEN 30000 + b.g * 10 + b.days * 150 END,
    CASE WHEN b.status = 'completed' THEN 0 END,
    CASE WHEN b.status = 'cancelled' THEN 'customer' END,
    gen_random_uuid(),
    CASE WHEN b.status = 'pending' THEN now() - interval '2 hours'
      ELSE b.start_date - interval '10 days' END,
    CASE WHEN b.status IN ('confirmed', 'active', 'completed')
      THEN b.start_date - interval '10 days' + interval '30 minutes' END
  FROM load_bookings b JOIN vehicles v ON v.id = b.vehicle_id;

  INSERT INTO payments (booking_id, method, amount, status, card_last4, reference, created_at)
  SELECT b.id, b.method, bk.total,
    CASE
      WHEN b.method = 'card' AND b.status = 'pending' THEN 'authorised'
      WHEN b.method = 'card' AND b.status = 'cancelled' THEN 'refunded'
      WHEN b.method = 'card' THEN 'paid'
      WHEN b.status IN ('pending', 'confirmed') THEN 'due_at_pickup'
      WHEN b.status = 'cancelled' THEN 'void'
      ELSE 'paid'
    END::payment_status,
    CASE WHEN b.method = 'card' THEN '4242' END,
    'PAY-0' || lpad(upper(to_hex(b.n)), 9, '0'), bk.created_at
  FROM load_bookings b JOIN bookings bk ON bk.id = b.id;

  INSERT INTO booking_events (booking_id, from_status, to_status, actor_id, actor_role, created_at)
  SELECT b.id, NULL, 'pending', b.customer_id, 'customer', bk.created_at
  FROM load_bookings b JOIN bookings bk ON bk.id = b.id;

  INSERT INTO booking_events (booking_id, from_status, to_status, actor_id, actor_role, created_at)
  SELECT b.id, 'pending', b.status,
    CASE WHEN b.status = 'cancelled' THEN b.customer_id ELSE d.user_id END,
    CASE WHEN b.status = 'cancelled' THEN 'customer' ELSE 'dealer' END,
    bk.created_at + interval '30 minutes'
  FROM load_bookings b
  JOIN bookings bk ON bk.id = b.id
  JOIN dealerships d ON d.id = b.dealership_id
  WHERE b.status <> 'pending';`;

const count = async (client, table) =>
  Number((await client.query(`SELECT count(*) FROM ${table}`)).rows[0].count);

/** Runs a script of several statements that take no parameters, in order. */
async function runEach(client, sql) {
  for (const statement of sql
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean)) {
    await client.query(statement);
  }
}

/**
 * Adds dealerships, customers, cars and bookings up to LOAD_SIZES, inside the
 * caller's transaction (the demo seed must already be in place).
 * @param {import('pg').ClientBase} client
 * @param {{ today: string }} options today in Karachi, YYYY-MM-DD
 */
export async function addLoadData(client, { today }) {
  const sizes = LOAD_SIZES;
  await client.query(DEALER_USERS_SQL, [sizes.dealerships]);
  await client.query(DEALERSHIPS_SQL, [CITIES]);
  await client.query(CUSTOMERS_SQL, [sizes.customers]);

  const newCars = sizes.vehicles - (await count(client, 'vehicles'));
  await client.query(VEHICLE_MAP_SQL, [newCars]);
  await runEach(client, VEHICLES_SQL);

  const bookable = Number(
    (await client.query(`SELECT count(*) FROM load_vehicles WHERE status <> 'archived'`)).rows[0]
      .count,
  );
  const newBookings = sizes.bookings - (await count(client, 'bookings'));
  const perCar = Math.ceil(newBookings / bookable);
  // Spread a car's bookings over its history and the months ahead, a week apart at least.
  const spacing = Math.max(14, Math.floor((sizes.historyDays * 1.5) / perCar));
  await client.query(BOOKING_PLAN_SQL, [today, perCar, spacing, newBookings, sizes.historyDays]);
  await runEach(client, BOOKINGS_SQL);
}
