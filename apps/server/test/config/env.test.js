import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { EnvError, loadEnv, REPO_ROOT, startupWarnings } from '../../src/config/env.js';
import { pgSslOption } from '../../src/db/ssl.js';

const valid = {
  DATABASE_URL: 'postgres://autolink:autolink@localhost:5432/autolink',
  JWT_SECRET: 'x'.repeat(32),
};

/** @returns {string[]} the problems loadEnv reports */
function problemsFor(source) {
  try {
    loadEnv(source);
  } catch (error) {
    expect(error).toBeInstanceOf(EnvError);
    return error.problems;
  }
  throw new Error('expected loadEnv to fail');
}

describe('loadEnv', () => {
  it('applies defaults for optional variables', () => {
    const env = loadEnv(valid);
    expect(env).toMatchObject({
      NODE_ENV: 'development',
      PORT: 4000,
      DB_POOL_MAX: 10,
      JWT_TTL_DAYS: 30,
      APP_TIMEZONE: 'Asia/Karachi',
      LOG_LEVEL: 'info',
      isProduction: false,
    });
    expect(env.UPLOAD_DIR).toBe(path.join(REPO_ROOT, 'uploads'));
    expect(Object.isFrozen(env)).toBe(true);
  });

  it('coerces numbers and treats empty strings as unset', () => {
    const env = loadEnv({ ...valid, PORT: '5000', DB_POOL_MAX: '', CLIENT_ORIGIN: '' });
    expect(env.PORT).toBe(5000);
    expect(env.DB_POOL_MAX).toBe(10);
    expect(env.CLIENT_ORIGIN).toBeUndefined();
  });

  it('reports every missing required variable at once', () => {
    expect(problemsFor({})).toEqual(['DATABASE_URL is required.', 'JWT_SECRET is required.']);
  });

  it.each([
    [{ DATABASE_URL: 'mysql://x' }, 'DATABASE_URL must be a postgres:// connection URL.'],
    [{ JWT_SECRET: 'short' }, 'JWT_SECRET must be at least 32 characters.'],
    [{ PORT: 'abc' }, 'PORT must be a whole number.'],
    [{ PORT: '70000' }, 'PORT must be at most 65535.'],
    [{ DB_POOL_MAX: '0' }, 'DB_POOL_MAX must be at least 1.'],
    [{ APP_TIMEZONE: 'UTC' }, 'APP_TIMEZONE must be Asia/Karachi (business dates rely on it).'],
  ])('rejects %o', (override, message) => {
    expect(problemsFor({ ...valid, ...override })).toEqual([message]);
  });

  it('refuses the example JWT secret in production only', () => {
    const example = { ...valid, JWT_SECRET: 'change-me-to-at-least-32-random-characters' };
    expect(loadEnv(example).JWT_SECRET).toBe(example.JWT_SECRET);
    expect(problemsFor({ ...example, NODE_ENV: 'production' })).toEqual([
      'JWT_SECRET is still the example value. Set a long random secret.',
    ]);
  });

  it('lists each problem in the error message', () => {
    expect(() => loadEnv({})).toThrow(/Invalid environment configuration:\n {2}- DATABASE_URL/);
  });

  it('trusts one proxy in development and none in production unless told (S2)', () => {
    expect(loadEnv(valid).trustProxy).toBe(1);
    expect(loadEnv({ ...valid, NODE_ENV: 'production' }).trustProxy).toBe(0);
    expect(loadEnv({ ...valid, NODE_ENV: 'production', TRUST_PROXY: '2' }).trustProxy).toBe(2);
    expect(problemsFor({ ...valid, TRUST_PROXY: '11' })).toEqual([
      'TRUST_PROXY must be at most 10.',
    ]);
  });

  it('verifies TLS for a remote production database by default (S5)', () => {
    const remote = { ...valid, DATABASE_URL: 'postgres://app:pw@db.example.com:5432/autolink' };
    expect(loadEnv(remote).databaseSsl).toBe('disable');
    expect(loadEnv({ ...remote, NODE_ENV: 'production' }).databaseSsl).toBe('verify-full');
    expect(loadEnv({ ...valid, NODE_ENV: 'production' }).databaseSsl).toBe('disable');
    expect(loadEnv({ ...remote, DATABASE_SSL: 'require' }).databaseSsl).toBe('require');
  });

  it.each([
    [
      { DATABASE_URL: 'postgres://a:b@db.example.com/x?sslmode=disable' },
      'Remove sslmode from DATABASE_URL and set DATABASE_SSL instead.',
    ],
    [{ DATABASE_SSL: 'prefer' }, 'DATABASE_SSL must be one of disable, require, verify-full.'],
    [{ DATABASE_CA_FILE: 'ca.pem' }, 'DATABASE_CA_FILE needs DATABASE_SSL=verify-full.'],
  ])('rejects TLS setting %o', (override, message) => {
    expect(problemsFor({ ...valid, ...override })).toEqual([message]);
  });

  it('warns about risky hosting settings in production only', () => {
    const remote = { ...valid, DATABASE_URL: 'postgres://app:pw@db.example.com:5432/autolink' };
    expect(startupWarnings(loadEnv(remote))).toEqual([]);
    const prod = loadEnv({ ...remote, NODE_ENV: 'production', DATABASE_SSL: 'disable' });
    expect(startupWarnings(prod)).toEqual([
      expect.stringMatching(/^TRUST_PROXY is not set/),
      expect.stringMatching(/^DATABASE_SSL=disable for a database on another host/),
    ]);
    const tidy = loadEnv({ ...remote, NODE_ENV: 'production', TRUST_PROXY: '1' });
    expect(startupWarnings(tidy)).toEqual([]);
  });
});

describe('pgSslOption', () => {
  it('maps each mode to the pg ssl option', () => {
    expect(pgSslOption('disable')).toBe(false);
    expect(pgSslOption('require')).toEqual({ rejectUnauthorized: false });
    expect(pgSslOption('verify-full')).toEqual({ rejectUnauthorized: true });
  });
});
