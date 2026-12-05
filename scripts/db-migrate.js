/**
 * npm run db:migrate        → run all pending migrations
 * npm run db:migrate:down   → roll back the latest migration (local use only)
 */
import { runMigrations } from '../apps/server/src/db/migrate.js';
import { runScript, say } from './lib/cli.js';

const direction = process.argv[2] === 'down' ? 'down' : 'up';

await runScript(async () => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is not set. Copy .env.example to .env.');
  const ran = await runMigrations({ databaseUrl, direction });
  if (ran.length === 0) say('Nothing to migrate.');
  ran.forEach((migration) =>
    say(`${direction === 'up' ? 'Applied' : 'Rolled back'} ${migration.name}`),
  );
});
