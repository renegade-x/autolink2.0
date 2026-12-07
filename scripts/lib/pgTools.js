/**
 * Runs PostgreSQL's command-line tools (pg_dump, psql) for the backup scripts. They
 * are found through PG_BIN (their folder, e.g. C:\Program Files\PostgreSQL\16\bin)
 * or, without it, on PATH.
 */
import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

/**
 * @param {'pg_dump' | 'psql'} tool
 * @param {string[]} args passed as an argument list, never through a shell
 * @returns {Promise<string>} standard output
 */
export async function runPgTool(tool, args) {
  const bin = process.env.PG_BIN ? path.join(process.env.PG_BIN, tool) : tool;
  try {
    const { stdout } = await run(bin, args, { maxBuffer: 64 * 1024 * 1024 });
    return stdout;
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error(
        `${tool} was not found. Add PostgreSQL's bin folder to PATH or set PG_BIN in .env.`,
        { cause: error },
      );
    }
    throw new Error(`${tool} failed: ${error.stderr?.trim() || error.message}`, { cause: error });
  }
}

/** Folder name for one backup: local time, sortable, safe on Windows. */
export function backupStamp(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}
