/**
 * npm run db:migrate        → run all pending migrations
 * npm run db:migrate:down   → roll back the latest migration (local use only)
 *
 * Connects as MIGRATION_DATABASE_URL when set: in production the schema owner runs
 * migrations and the API's own role (DATABASE_URL) can only read and write rows (S5).
 * TLS follows DATABASE_SSL / DATABASE_CA_FILE, as for the API.
 */
import { runMigrations } from '../apps/server/src/db/migrate.js';
import { DATABASE_SSL_MODES, pgSslOption, resolveSslMode } from '../apps/server/src/db/ssl.js';
import { runScript, say } from './lib/cli.js';

const direction = process.argv[2] === 'down' ? 'down' : 'up';

/** @param {NodeJS.ProcessEnv} env */
function sslFor(env, databaseUrl) {
  const mode = env.DATABASE_SSL || undefined;
  if (mode && !DATABASE_SSL_MODES.includes(mode)) {
    throw new Error(`DATABASE_SSL must be one of ${DATABASE_SSL_MODES.join(', ')}.`);
  }
  const isProduction = env.NODE_ENV === 'production';
  return pgSslOption(
    resolveSslMode({ mode, databaseUrl, isProduction }),
    env.DATABASE_CA_FILE || undefined,
  );
}

await runScript(async () => {
  const databaseUrl = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is not set. Copy .env.example to .env.');
  const ssl = sslFor(process.env, databaseUrl);
  const ran = await runMigrations({ databaseUrl, ssl, direction });
  if (ran.length === 0) say('Nothing to migrate.');
  ran.forEach((migration) =>
    say(`${direction === 'up' ? 'Applied' : 'Rolled back'} ${migration.name}`),
  );
});
