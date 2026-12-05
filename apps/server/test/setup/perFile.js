/**
 * Before each test file: start from empty tables (schema and migration history kept).
 */
import { beforeAll } from 'vitest';

import { truncateAllTables } from '../../src/db/migrate.js';
import { connectTestDb } from '../helpers/db.js';

beforeAll(async () => {
  const db = await connectTestDb();
  try {
    await truncateAllTables(db);
  } finally {
    await db.end();
  }
});
