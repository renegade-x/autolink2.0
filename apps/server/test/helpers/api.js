/**
 * Supertest helpers. Each agent keeps its own cookies and comes from its own IP,
 * so the per-IP auth rate limits only trigger in the test that wants them.
 */
import request from 'supertest';

import { hashPassword } from '../../src/lib/passwords.js';
import { insertUser } from './db.js';

export const TEST_PASSWORD = 'Password123';

let ipCounter = 0;
/** A unique documentation-range IP per call (198.18.0.0/15 is reserved for testing). */
export function nextIp() {
  ipCounter += 1;
  return `198.18.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`;
}

/**
 * A cookie-keeping client with its own client IP.
 * @param {import('express').Express} app
 * @param {string} [ip]
 */
export function agentFor(app, ip = nextIp()) {
  return request.agent(app).set('X-Forwarded-For', ip);
}

let passwordHash;
/** Inserts an active user whose password is TEST_PASSWORD (hashed once per file). */
export async function insertUserWithPassword(db, overrides = {}) {
  passwordHash ??= await hashPassword(TEST_PASSWORD);
  return insertUser(db, { password_hash: passwordHash, ...overrides });
}

/**
 * Inserts a user and signs an agent in as them.
 * @returns {Promise<{ agent: ReturnType<typeof agentFor>, user: Record<string, any> }>}
 */
export async function signedInAgent(app, db, overrides = {}, { remember = false } = {}) {
  const user = await insertUserWithPassword(db, overrides);
  const agent = agentFor(app);
  await agent
    .post('/api/auth/login')
    .send({ email: user.email, password: TEST_PASSWORD, remember })
    .expect(200);
  return { agent, user };
}

/**
 * The parsed Set-Cookie line for a cookie, attributes lower-cased.
 * @param {import('supertest').Response} res
 * @param {string} name
 */
export function parseSetCookie(res, name) {
  const line = (res.headers['set-cookie'] ?? []).find((c) => c.startsWith(`${name}=`));
  if (!line) return null;
  const [pair, ...attributes] = line.split(';').map((part) => part.trim());
  const value = pair.slice(name.length + 1);
  const attrs = Object.fromEntries(
    attributes.map((attr) => {
      const [key, ...rest] = attr.split('=');
      return [key.toLowerCase(), rest.length ? rest.join('=') : true];
    }),
  );
  return { value, ...attrs };
}
