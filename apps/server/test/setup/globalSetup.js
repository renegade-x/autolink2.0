/**
 * Once per test run: rebuild the test database from the migrations so tests
 * always run against the current schema.
 */
import { assertSafeToReset, dropAllObjects, runMigrations } from '../../src/db/migrate.js';

export default async function setup() {
  const databaseUrl = process.env.TEST_DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      'TEST_DATABASE_URL is not set. Copy .env.example to .env and create autolink_test.',
    );
  }
  const name = assertSafeToReset(databaseUrl);
  // Guard against pointing tests at the development database by mistake.
  if (!name.endsWith('_test')) {
    throw new Error(
      `Refusing to run tests against "${name}": the test database name must end in _test.`,
    );
  }
  await dropAllObjects(databaseUrl);
  await runMigrations({ databaseUrl });
}
