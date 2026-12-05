/**
 * npm run db:reset → drop everything, migrate, seed. Development only: refuses in
 * production and on any non-local database.
 */
import { assertSafeToReset, dropAllObjects, runMigrations } from '../apps/server/src/db/migrate.js';
import { seed } from '../db/seed/seed.js';
import { runScript, say } from './lib/cli.js';

await runScript(async () => {
  const databaseUrl = process.env.DATABASE_URL;
  const name = assertSafeToReset(databaseUrl);

  say(`Resetting database "${name}"...`);
  await dropAllObjects(databaseUrl);
  const ran = await runMigrations({ databaseUrl });
  say(`Applied ${ran.length} migrations.`);

  const summary = await seed({ databaseUrl, uploadDir: process.env.UPLOAD_DIR ?? './uploads' });
  say(`Seeded: ${summary}`);
  say('Done. Demo accounts are listed in README.md (development only).');
});
