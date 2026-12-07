/**
 * npm run db:restore -- <timestamp> → loads backups/<timestamp>.sql into DATABASE_URL
 * and puts backups/<timestamp>-uploads back as UPLOAD_DIR. Replaces what is there, so
 * like db:reset it refuses production and non-local databases.
 */
import { cp, rm, stat } from 'node:fs/promises';
import path from 'node:path';

import { assertSafeToReset } from '../apps/server/src/db/migrate.js';
import { runScript, say } from './lib/cli.js';
import { runPgTool } from './lib/pgTools.js';

const BACKUP_DIR = 'backups';

await runScript(async () => {
  const stamp = process.argv[2];
  if (!stamp) throw new Error('Usage: npm run db:restore -- <timestamp> (see the backups folder)');
  const databaseUrl = process.env.DATABASE_URL;
  const name = assertSafeToReset(databaseUrl);
  const sqlFile = path.join(BACKUP_DIR, `${stamp}.sql`);
  await stat(sqlFile).catch((error) => {
    throw new Error(`${sqlFile} does not exist.`, { cause: error });
  });

  say(`Restoring "${name}" from ${sqlFile}...`);
  await runPgTool('psql', [
    '--quiet',
    '--no-psqlrc',
    '--set=ON_ERROR_STOP=1',
    '--single-transaction',
    `--file=${sqlFile}`,
    `--dbname=${databaseUrl}`,
  ]);

  const uploadDir = process.env.UPLOAD_DIR ?? './uploads';
  const uploadsCopy = path.join(BACKUP_DIR, `${stamp}-uploads`);
  const hasUploads = await stat(uploadsCopy).then(
    () => true,
    () => false,
  );
  if (hasUploads) {
    await rm(uploadDir, { recursive: true, force: true });
    await cp(uploadsCopy, uploadDir, { recursive: true });
    say(`Uploads restored to ${uploadDir}.`);
  }
  say('Done.');
});
