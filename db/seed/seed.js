/**
 * npm run db:seed → replace all data with the deterministic demo data set.
 * Development only (same safety checks as db:reset). Run after migrations.
 */
import bcrypt from 'bcrypt';
import { Client } from 'pg';

import { passwordSchema, todayInKarachi } from '@autolink/shared';

import { assertSafeToReset, truncateAllTables } from '../../apps/server/src/db/migrate.js';
import { runScript, say } from '../../scripts/lib/cli.js';
import { buildBookings } from './bookings.js';
import { DEMO_PASSWORDS } from './data.js';
import { buildDefaultRules, buildFeatures, buildFleet, buildPeople } from './fleet.js';
import { writeSeedImages } from './images.js';
import { insertRows } from './insert.js';
import { buildNotifications } from './notifications.js';
import { createRandom } from './random.js';

const RANDOM_SEED = 20261206;
const BCRYPT_COST = 12;

function readAdminCredentials(env) {
  const email = env.SEED_ADMIN_EMAIL;
  const password = env.SEED_ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error('Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in .env before seeding.');
  }
  const check = passwordSchema.safeParse(password);
  if (!check.success) throw new Error(`SEED_ADMIN_PASSWORD: ${check.error.issues[0].message}`);
  return { email: email.trim().toLowerCase(), password };
}

async function hashPasswords(adminPassword) {
  const [admin, dealer, customer] = await Promise.all(
    [adminPassword, DEMO_PASSWORDS.dealer, DEMO_PASSWORDS.customer].map((p) =>
      bcrypt.hash(p, BCRYPT_COST),
    ),
  );
  return { admin, dealer, customer };
}

/** Builds every row in memory; nothing touches the database yet. */
function buildDataSet({ now, admin, hashes }) {
  const rng = createRandom(RANDOM_SEED);
  const today = todayInKarachi(now);
  const people = buildPeople({ rng, now, admin, hashes });
  const features = buildFeatures(rng);
  const fleet = buildFleet({ rng, dealers: people.dealers, features });
  const trips = buildBookings({
    rng,
    now,
    today,
    vehicles: fleet.vehicles,
    customers: people.customers,
  });
  const notifications = buildNotifications({
    rng,
    now,
    ...trips,
    vehicles: fleet.vehicles,
    customers: people.customers,
  });
  const active = fleet.vehicles.filter((v) => v.status === 'active');
  const favourites = people.customers.flatMap((customer, i) =>
    rng.sample(active, i % 5).map((vehicle) => ({
      user_id: customer.id,
      vehicle_id: vehicle.id,
      created_at: now,
    })),
  );
  const defaultRules = buildDefaultRules(rng, people.dealers);
  return { people, features, fleet, trips, notifications, favourites, defaultRules };
}

/** Insert order follows foreign keys. */
function tablesInOrder({
  people,
  features,
  fleet,
  trips,
  notifications,
  favourites,
  defaultRules,
}) {
  return [
    ['users', people.users],
    ['dealerships', people.dealers.map((d) => d.dealership)],
    ['dealership_default_rules', defaultRules],
    ['features', features],
    ['vehicles', fleet.vehicleRows],
    ['vehicle_features', fleet.vehicleFeatures],
    ['vehicle_rules', fleet.rules],
    ['vehicle_images', fleet.images],
    ['availability_blocks', trips.blocks],
    ['bookings', trips.bookings],
    ['booking_events', trips.events],
    ['payments', trips.payments],
    ['reviews', trips.reviews],
    ['favourites', favourites],
    ['notifications', notifications],
  ];
}

/**
 * Replaces all data with the demo set and writes placeholder photos.
 * @param {{ databaseUrl: string, uploadDir: string, now?: Date, env?: NodeJS.ProcessEnv }} options
 * @returns {Promise<string>} short summary
 */
export async function seed({ databaseUrl, uploadDir, now = new Date(), env = process.env }) {
  assertSafeToReset(databaseUrl, env);
  const admin = readAdminCredentials(env);
  const data = buildDataSet({ now, admin, hashes: await hashPasswords(admin.password) });

  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query('BEGIN');
    await truncateAllTables(client);
    for (const [table, rows] of tablesInOrder(data)) await insertRows(client, table, rows);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }

  const modelKeyByVehicle = new Map(data.fleet.vehicles.map((v) => [v.id, v.modelKey]));
  await writeSeedImages(
    uploadDir,
    data.fleet.images.map((image) => ({
      vehicleId: image.vehicle_id,
      id: image.id,
      modelKey: modelKeyByVehicle.get(image.vehicle_id),
    })),
  );

  return tablesInOrder(data)
    .map(([table, rows]) => `${rows.length} ${table}`)
    .join(', ');
}

if (import.meta.main) {
  await runScript(async () => {
    const summary = await seed({
      databaseUrl: process.env.DATABASE_URL,
      uploadDir: process.env.UPLOAD_DIR ?? './uploads',
    });
    say(`Seeded: ${summary}`);
  });
}
