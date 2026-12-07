/**
 * TLS for PostgreSQL connections (SECURITY_AUDIT S5). Used by the API pool and by the
 * migration script, which runs without the full env validation.
 */
import { readFileSync } from 'node:fs';

export const DATABASE_SSL_MODES = Object.freeze(['disable', 'require', 'verify-full']);

/** Hosts on this machine, where an unencrypted connection never leaves the box. */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/** @param {string} databaseUrl */
export function isLocalDatabase(databaseUrl) {
  return LOCAL_HOSTS.has(new URL(databaseUrl).hostname);
}

/**
 * The TLS mode to use: the explicit one, else `verify-full` for a production database on
 * another machine and `disable` otherwise (development, tests, a database on the same host).
 * @param {{ mode?: string, databaseUrl: string, isProduction: boolean }} options
 * @returns {'disable' | 'require' | 'verify-full'}
 */
export function resolveSslMode({ mode, databaseUrl, isProduction }) {
  if (mode) return /** @type {any} */ (mode);
  return isProduction && !isLocalDatabase(databaseUrl) ? 'verify-full' : 'disable';
}

/**
 * The `ssl` option for `pg`. `verify-full` checks the certificate chain and host name,
 * against `caFile` when the provider uses its own certificate authority.
 * @param {'disable' | 'require' | 'verify-full'} mode
 * @param {string} [caFile]
 * @returns {false | import('node:tls').ConnectionOptions}
 */
export function pgSslOption(mode, caFile) {
  if (mode === 'disable') return false;
  if (mode === 'require') return { rejectUnauthorized: false };
  return caFile
    ? { rejectUnauthorized: true, ca: readFileSync(caFile, 'utf8') }
    : { rejectUnauthorized: true };
}
