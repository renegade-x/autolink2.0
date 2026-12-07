/**
 * npm run db:seed:load → the demo data set plus the load data set (PRD 7:
 * 10,000 cars, 50,000 bookings) for load tests. Development only: drops
 * everything first, like db:reset. Run `npm run db:reset` to go back to the demo.
 */
import { Client } from 'pg';

import { todayInKarachi } from '@autolink/shared';

import { assertSafeToReset, dropAllObjects, runMigrations } from '../apps/server/src/db/migrate.js';
import { addLoadData } from '../db/seed/load.js';
import { seed } from '../db/seed/seed.js';
import { runScript, say } from './lib/cli.js';

const TABLES = ['dealerships', 'users', 'vehicles', 'vehicle_images', 'bookings', 'payments'];

await runScript(async () => {
  const databaseUrl = process.env.DATABASE_URL;
  const name = assertSafeToReset(databaseUrl);

  say(`Resetting database "${name}" with the load data set...`);
  await dropAllObjects(databaseUrl);
  await runMigrations({ databaseUrl });
  await seed({ databaseUrl, uploadDir: process.env.UPLOAD_DIR ?? './uploads' });

  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query('BEGIN');
    await addLoadData(client, { today: todayInKarachi() });
    await client.query('COMMIT');
    await client.query('ANALYZE');
    const counts = [];
    for (const table of TABLES) {
      const { rows } = await client.query(`SELECT count(*) FROM ${table}`);
      counts.push(`${rows[0].count} ${table}`);
    }
    say(`Loaded: ${counts.join(', ')}.`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
  say('Done. Run `npm run db:reset` to return to the demo data set.');
});
