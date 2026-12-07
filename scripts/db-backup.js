/**
 * npm run db:backup → backups/<timestamp>.sql (pg_dump, plain SQL that drops and
 * recreates every object) and backups/<timestamp>-uploads/ (a copy of UPLOAD_DIR, as
 * photos live on disk, not in the database). Restore with npm run db:restore.
 */
import { cp, mkdir, stat } from 'node:fs/promises';
import path from 'node:path';

import { runScript, say } from './lib/cli.js';
import { backupStamp, runPgTool } from './lib/pgTools.js';

const BACKUP_DIR = 'backups';

await runScript(async () => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is not set. Copy .env.example to .env.');
  const uploadDir = process.env.UPLOAD_DIR ?? './uploads';
  const stamp = backupStamp();
  await mkdir(BACKUP_DIR, { recursive: true });

  const sqlFile = path.join(BACKUP_DIR, `${stamp}.sql`);
  await runPgTool('pg_dump', [
    '--clean',
    '--if-exists',
    '--no-owner',
    '--no-privileges',
    `--file=${sqlFile}`,
    `--dbname=${databaseUrl}`,
  ]);
  say(`Database: ${sqlFile} (${Math.round((await stat(sqlFile)).size / 1024)} KB)`);

  const uploadsCopy = path.join(BACKUP_DIR, `${stamp}-uploads`);
  await cp(uploadDir, uploadsCopy, { recursive: true, force: true }).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
    say('No uploads folder yet; nothing to copy.');
  });
  say(`Uploads: ${uploadsCopy}`);
  say(`Restore with: npm run db:restore -- ${stamp}`);
});
