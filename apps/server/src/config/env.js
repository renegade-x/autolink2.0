/**
 * Environment configuration (ARCHITECTURE 4). Every variable is validated once
 * with zod; the server refuses to start with a clear message when one is wrong.
 */
import path from 'node:path';

import { APP_TIMEZONE } from '@autolink/shared';
import { z } from 'zod';

/** Repository root, so relative paths in .env do not depend on the working directory. */
export const REPO_ROOT = path.resolve(import.meta.dirname, '../../../..');

const EXAMPLE_JWT_SECRET = 'change-me-to-at-least-32-random-characters';
const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'];

const postgresUrl = (name) =>
  z
    .string({ error: `${name} is required.` })
    .regex(/^postgres(ql)?:\/\//, `${name} must be a postgres:// connection URL.`);

const intVar = (name, min, max, fallback) =>
  z.coerce
    .number({ error: `${name} must be a whole number.` })
    .int(`${name} must be a whole number.`)
    .min(min, `${name} must be at least ${min}.`)
    .max(max, `${name} must be at most ${max}.`)
    .default(fallback);

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: intVar('PORT', 1, 65535, 4000),
    DATABASE_URL: postgresUrl('DATABASE_URL'),
    TEST_DATABASE_URL: postgresUrl('TEST_DATABASE_URL').optional(),
    DB_POOL_MAX: intVar('DB_POOL_MAX', 1, 100, 10),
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
    if (env.NODE_ENV === 'production' && env.JWT_SECRET === EXAMPLE_JWT_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['JWT_SECRET'],
        message: 'JWT_SECRET is still the example value. Set a long random secret.',
      });
    }
  })
  .transform((env) => ({
    ...env,
    UPLOAD_DIR: path.resolve(REPO_ROOT, env.UPLOAD_DIR),
    isProduction: env.NODE_ENV === 'production',
    isTest: env.NODE_ENV === 'test',
  }));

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
