/**
 * Environment configuration (ARCHITECTURE 4). Every variable is validated once
 * with zod; the server refuses to start with a clear message when one is wrong.
 */
import path from 'node:path';

import { APP_TIMEZONE } from '@autolink/shared';
import { z } from 'zod';

import { DATABASE_SSL_MODES, isLocalDatabase, resolveSslMode } from '../db/ssl.js';

/** Repository root, so relative paths in .env do not depend on the working directory. */
export const REPO_ROOT = path.resolve(import.meta.dirname, '../../../..');

const EXAMPLE_JWT_SECRET = 'change-me-to-at-least-32-random-characters';
const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'];

const postgresUrl = (name) =>
  z
    .string({ error: `${name} is required.` })
    .regex(/^postgres(ql)?:\/\//, `${name} must be a postgres:// connection URL.`);

const intRange = (name, min, max) =>
  z.coerce
    .number({ error: `${name} must be a whole number.` })
    .int(`${name} must be a whole number.`)
    .min(min, `${name} must be at least ${min}.`)
    .max(max, `${name} must be at most ${max}.`);

const intVar = (name, min, max, fallback) => intRange(name, min, max).default(fallback);

/** Proxies in front of the API in development and tests (the test agents set X-Forwarded-For). */
const DEV_TRUST_PROXY = 1;
const MAX_PROXY_HOPS = 10;

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: intVar('PORT', 1, 65535, 4000),
    DATABASE_URL: postgresUrl('DATABASE_URL'),
    TEST_DATABASE_URL: postgresUrl('TEST_DATABASE_URL').optional(),
    DB_POOL_MAX: intVar('DB_POOL_MAX', 1, 100, 10),
    DATABASE_SSL: z
      .enum(DATABASE_SSL_MODES, `DATABASE_SSL must be one of ${DATABASE_SSL_MODES.join(', ')}.`)
      .optional(),
    DATABASE_CA_FILE: z.string().min(1).optional(),
    TRUST_PROXY: intRange('TRUST_PROXY', 0, MAX_PROXY_HOPS).optional(),
    JWT_SECRET: z
      .string({ error: 'JWT_SECRET is required.' })
      .min(32, 'JWT_SECRET must be at least 32 characters.'),
    JWT_TTL_DAYS: intVar('JWT_TTL_DAYS', 1, 365, 30),
    UPLOAD_DIR: z.string().min(1).default('./uploads'),
    CLIENT_ORIGIN: z.url('CLIENT_ORIGIN must be a URL.').optional(),
    APP_TIMEZONE: z
      .literal(APP_TIMEZONE, `APP_TIMEZONE must be ${APP_TIMEZONE} (business dates rely on it).`)
      .default(APP_TIMEZONE),
    LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
  })
  .superRefine((env, ctx) => {
    // node-postgres lets sslmode in the URL override the ssl option, which would bypass DATABASE_SSL.
    if (/[?&]sslmode=/i.test(env.DATABASE_URL)) {
      ctx.addIssue({
        code: 'custom',
        path: ['DATABASE_URL'],
        message: 'Remove sslmode from DATABASE_URL and set DATABASE_SSL instead.',
      });
    }
    if (env.DATABASE_CA_FILE && env.DATABASE_SSL !== 'verify-full') {
      ctx.addIssue({
        code: 'custom',
        path: ['DATABASE_CA_FILE'],
        message: 'DATABASE_CA_FILE needs DATABASE_SSL=verify-full.',
      });
    }
    if (env.NODE_ENV === 'production' && env.JWT_SECRET === EXAMPLE_JWT_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['JWT_SECRET'],
        message: 'JWT_SECRET is still the example value. Set a long random secret.',
      });
    }
  })
  .transform((env) => {
    const isProduction = env.NODE_ENV === 'production';
    return {
      ...env,
      UPLOAD_DIR: path.resolve(REPO_ROOT, env.UPLOAD_DIR),
      DATABASE_CA_FILE: env.DATABASE_CA_FILE && path.resolve(REPO_ROOT, env.DATABASE_CA_FILE),
      databaseSsl: resolveSslMode({
        mode: env.DATABASE_SSL,
        databaseUrl: env.DATABASE_URL,
        isProduction,
      }),
      // Production trusts no X-Forwarded-For unless told how many proxies there are (S2).
      trustProxy: env.TRUST_PROXY ?? (isProduction ? 0 : DEV_TRUST_PROXY),
      isProduction,
      isTest: env.NODE_ENV === 'test',
    };
  });

/** @typedef {z.output<typeof envSchema>} Env */

export class EnvError extends Error {
  /** @param {string[]} problems */
  constructor(problems) {
    super(`Invalid environment configuration:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'EnvError';
    this.problems = problems;
  }
}

/**
 * Parses and validates environment variables. Empty strings count as unset.
 * @param {Record<string, string | undefined>} [source]
 * @returns {Readonly<Env>}
 * @throws {EnvError}
 */
export function loadEnv(source = process.env) {
  const values = Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined && value !== ''),
  );
  const result = envSchema.safeParse(values);
  if (!result.success) {
    throw new EnvError(result.error.issues.map((issue) => issue.message));
  }
  return Object.freeze(result.data);
}

/**
 * Hosting settings that are allowed but worth a second look (SECURITY_AUDIT S2, S5),
 * logged once at start-up.
 * @param {Readonly<Env>} env
 * @returns {string[]}
 */
export function startupWarnings(env) {
  if (!env.isProduction) return [];
  const warnings = [];
  if (env.TRUST_PROXY === undefined) {
    warnings.push(
      'TRUST_PROXY is not set, so X-Forwarded-For is ignored and rate limits use the address of whatever connects directly. Behind a proxy or load balancer, set TRUST_PROXY to the number of proxies.',
    );
  }
  if (env.databaseSsl === 'disable' && !isLocalDatabase(env.DATABASE_URL)) {
    warnings.push(
      'DATABASE_SSL=disable for a database on another host: traffic to PostgreSQL is not encrypted.',
    );
  } else if (env.databaseSsl === 'require') {
    warnings.push(
      'DATABASE_SSL=require encrypts but does not check the server certificate; prefer verify-full.',
    );
  }
  return warnings;
}

/** @type {Readonly<Env> | undefined} */
let cached;

/**
 * The validated environment of this process, parsed on first use.
 * @returns {Readonly<Env>}
 */
export function getEnv() {
  cached ??= loadEnv();
  return cached;
}
