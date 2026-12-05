import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { EnvError, loadEnv, REPO_ROOT } from '../../src/config/env.js';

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
});
