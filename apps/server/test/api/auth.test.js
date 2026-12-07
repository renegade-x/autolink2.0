import cookieParser from 'cookie-parser';
import express from 'express';
import jwt from 'jsonwebtoken';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../../src/app.js';
import { getEnv } from '../../src/config/env.js';
import { truncateAllTables } from '../../src/db/migrate.js';
import { closePool } from '../../src/db/pool.js';
import { SESSION_COOKIE } from '../../src/lib/session.js';
import { attachUser, requireRole } from '../../src/middleware/auth.js';
import { errorHandler } from '../../src/middleware/errorHandler.js';
import {
  agentFor,
  insertUserWithPassword,
  parseSetCookie,
  signedInAgent,
  TEST_PASSWORD,
} from '../helpers/api.js';
import { connectTestDb } from '../helpers/db.js';

const app = createApp();
/** @type {import('pg').Client} */
let db;

beforeAll(async () => {
  db = await connectTestDb();
});
beforeEach(async () => {
  await truncateAllTables(db);
});
afterAll(async () => {
  await db.end();
  await closePool();
});

const validSignup = (overrides = {}) => ({
  fullName: 'Ayesha Malik',
  email: `ayesha${crypto.randomUUID().slice(0, 8)}@mail.test`,
  password: 'Lahore2027',
  role: 'customer',
  ...overrides,
});

const DAY_SECONDS = 24 * 60 * 60;

/** Signs in as a new user and returns the raw session token. */
async function sessionToken(overrides = {}) {
  const user = await insertUserWithPassword(db, overrides);
  const res = await agentFor(app)
    .post('/api/auth/login')
    .send({ email: user.email, password: TEST_PASSWORD })
    .expect(200);
  return parseSetCookie(res, SESSION_COOKIE).value;
}

describe('POST /api/auth/signup', () => {
  it('creates a customer, signs them in and never returns secrets', async () => {
    const agent = agentFor(app);
    const res = await agent
      .post('/api/auth/signup')
      .send(validSignup({ email: '  Ayesha@Mail.TEST ', phone: '+92 300-1234567' }))
      .expect(201);

    expect(res.body.user).toMatchObject({
      email: 'ayesha@mail.test',
      fullName: 'Ayesha Malik',
      phone: '+923001234567',
      role: 'customer',
      status: 'active',
      avatarUrl: null,
    });
    expect(Object.keys(res.body.user).sort()).toEqual(
      ['avatarUrl', 'createdAt', 'email', 'fullName', 'id', 'phone', 'role', 'status'].sort(),
    );

    const me = await agent.get('/api/auth/me').expect(200);
    expect(me.body.user.id).toBe(res.body.user.id);
  });

  it('sets an httpOnly, SameSite=Lax browser-session cookie', async () => {
    const res = await agentFor(app).post('/api/auth/signup').send(validSignup()).expect(201);
    const cookie = parseSetCookie(res, SESSION_COOKIE);
    expect(cookie).toMatchObject({ httponly: true, samesite: 'Lax', path: '/' });
    expect(cookie['max-age']).toBeUndefined();
    expect(cookie.expires).toBeUndefined();
    expect(cookie.secure).toBeUndefined(); // only in production
  });

  it('gives a new dealer an empty dealership in the same step', async () => {
    const res = await agentFor(app)
      .post('/api/auth/signup')
      .send(validSignup({ role: 'dealer' }))
      .expect(201);
    const { rows } = await db.query(
      'SELECT business_name, city FROM dealerships WHERE user_id = $1',
      [res.body.user.id],
    );
    expect(rows).toEqual([{ business_name: null, city: null }]);
  });

  it('does not create a dealership for a customer', async () => {
    const res = await agentFor(app).post('/api/auth/signup').send(validSignup()).expect(201);
    const { rows } = await db.query('SELECT 1 FROM dealerships WHERE user_id = $1', [
      res.body.user.id,
    ]);
    expect(rows).toHaveLength(0);
  });

  it.each([
    ['fullName', { fullName: 'A' }, 'Full name must be at least 2 characters.'],
    ['fullName', { fullName: 'A'.repeat(51) }, 'Full name must be at most 50 characters.'],
    ['email', { email: 'not-an-email' }, 'Enter a valid email address.'],
    ['email', { email: '' }, 'Enter your email address.'],
    ['password', { password: 'Abc123' }, 'Password must be at least 8 characters.'],
    ['password', { password: `A1${'x'.repeat(63)}` }, 'Password must be at most 64 characters.'],
    ['password', { password: '12345678' }, 'Password must include at least one letter.'],
    ['password', { password: 'abcdefgh' }, 'Password must include at least one number.'],
    ['role', { role: 'admin' }, 'Choose customer or dealer.'],
    ['phone', { phone: '0300' }, 'Enter 10 to 15 digits.'],
    ['phone', { phone: '0300-abc-4567' }, 'Use digits, spaces, dashes and an optional leading +.'],
  ])('422 for an invalid %s (%o)', async (path, override, message) => {
    const res = await agentFor(app)
      .post('/api/auth/signup')
      .send(validSignup(override))
      .expect(422);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.body.details).toContainEqual({ path, message });
    expect(parseSetCookie(res, SESSION_COOKIE)).toBeNull();
  });

  it('409 for an email that exists in a different case, creating nothing', async () => {
    await insertUserWithPassword(db, { email: 'hamza@mail.test' });
    const res = await agentFor(app)
      .post('/api/auth/signup')
      .send(validSignup({ email: 'Hamza@Mail.test', role: 'dealer' }))
      .expect(409);
    expect(res.body).toEqual({
      error: 'An account with this email already exists.',
      code: 'DUPLICATE',
    });
    const { rows } = await db.query('SELECT count(*)::int AS n FROM dealerships');
    expect(rows[0].n).toBe(0);
  });
});

describe('POST /api/auth/login', () => {
  it('signs in with the right password, any email case', async () => {
    const user = await insertUserWithPassword(db, { email: 'imran@prestige.test', role: 'dealer' });
    const res = await agentFor(app)
      .post('/api/auth/login')
      .send({ email: 'IMRAN@prestige.test', password: TEST_PASSWORD })
      .expect(200);
    expect(res.body.user).toMatchObject({ id: user.id, role: 'dealer' });
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.user.tokenVersion).toBeUndefined();
  });

  it('"remember me" keeps the cookie for JWT_TTL_DAYS', async () => {
    const user = await insertUserWithPassword(db);
    const res = await agentFor(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: TEST_PASSWORD, remember: true })
      .expect(200);
    const cookie = parseSetCookie(res, SESSION_COOKIE);
    expect(Number(cookie['max-age'])).toBe(getEnv().JWT_TTL_DAYS * DAY_SECONDS);
    expect(cookie).toMatchObject({ httponly: true, samesite: 'Lax' });
    const claims = jwt.decode(cookie.value);
    expect(claims.exp - claims.iat).toBe(getEnv().JWT_TTL_DAYS * DAY_SECONDS);
  });

  it('without "remember me" the cookie ends with the browser and the token after a day', async () => {
    const user = await insertUserWithPassword(db);
    const res = await agentFor(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: TEST_PASSWORD })
      .expect(200);
    const cookie = parseSetCookie(res, SESSION_COOKIE);
    expect(cookie['max-age']).toBeUndefined();
    const claims = jwt.decode(cookie.value);
    expect(claims.exp - claims.iat).toBe(DAY_SECONDS);
  });

  it('wrong password and unknown email get the same generic 401', async () => {
    const user = await insertUserWithPassword(db);
    const wrongPassword = await agentFor(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'Wrong12345' })
      .expect(401);
    const unknownEmail = await agentFor(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@mail.test', password: TEST_PASSWORD })
      .expect(401);
    const expected = { error: 'Email or password is incorrect.', code: 'INVALID_CREDENTIALS' };
    expect(wrongPassword.body).toEqual(expected);
    expect(unknownEmail.body).toEqual(expected);
    expect(parseSetCookie(wrongPassword, SESSION_COOKIE)).toBeNull();
  });

  it('does not apply password rules at login (no hints about the rules)', async () => {
    const res = await agentFor(app)
      .post('/api/auth/login')
      .send({ email: 'a@mail.test', password: 'x' })
      .expect(401);
    expect(res.body.code).toBe('INVALID_CREDENTIALS');
  });

  it('422 when fields are missing', async () => {
    const res = await agentFor(app).post('/api/auth/login').send({}).expect(422);
    expect(res.body.details.map((d) => d.path)).toEqual(['email', 'password']);
  });

  it('403 for a suspended account with the right password', async () => {
    const user = await insertUserWithPassword(db, { status: 'suspended' });
    const res = await agentFor(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: TEST_PASSWORD })
      .expect(403);
    expect(res.body.code).toBe('ACCOUNT_SUSPENDED');
    expect(parseSetCookie(res, SESSION_COOKIE)).toBeNull();
  });

  // Eleven cost-12 bcrypt checks take ~5.5 s on the dev machine, past the 5 s default.
  it('429 after 10 attempts from one IP within 15 minutes; other IPs unaffected', async () => {
    const attacker = agentFor(app);
    for (let i = 0; i < 10; i += 1) {
      await attacker
        .post('/api/auth/login')
        .send({ email: 'x@mail.test', password: 'Wrong12345' })
        .expect(401);
    }
    const blocked = await attacker
      .post('/api/auth/login')
      .send({ email: 'x@mail.test', password: 'Wrong12345' })
      .expect(429);
    expect(blocked.body).toEqual({
      error: 'Too many sign-in attempts. Please wait 15 minutes and try again.',
      code: 'RATE_LIMITED',
    });
    expect(blocked.headers.ratelimit).toBeDefined();

    await agentFor(app)
      .post('/api/auth/login')
      .send({ email: 'x@mail.test', password: 'Wrong12345' })
      .expect(401);
  }, 20_000);
});

describe('session lifecycle', () => {
  it('GET /api/auth/me is 200 { user: null } for guests', async () => {
    const res = await agentFor(app).get('/api/auth/me').expect(200);
    expect(res.body).toEqual({ user: null });
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('logout clears the cookie and the session', async () => {
    const { agent } = await signedInAgent(app, db);
    const res = await agent.post('/api/auth/logout').expect(204);
    const cookie = parseSetCookie(res, SESSION_COOKIE);
    expect(cookie.value).toBe('');
    expect(new Date(cookie.expires).getTime()).toBeLessThan(Date.now());
    expect((await agent.get('/api/auth/me')).body).toEqual({ user: null });
  });

  it('logout works for guests too', async () => {
    await agentFor(app).post('/api/auth/logout').expect(204);
  });

  it.each([
    ['tampered', (token) => `${token.slice(0, -2)}xx`],
    ['signed with another secret', (token) => jwt.sign(jwt.decode(token), 'x'.repeat(40))],
    ['unsigned (alg none)', (token) => jwt.sign(jwt.decode(token), null, { algorithm: 'none' })],
    ['garbage', () => 'not-a-jwt'],
  ])('a %s token means signed out, and the cookie is cleared', async (_label, forge) => {
    const token = await sessionToken();
    const valid = await agentFor(app)
      .get('/api/auth/me')
      .set('Cookie', `${SESSION_COOKIE}=${token}`);
    expect(valid.body.user).not.toBeNull();

    const res = await agentFor(app)
      .get('/api/auth/me')
      .set('Cookie', `${SESSION_COOKIE}=${forge(token)}`)
      .expect(200);
    expect(res.body).toEqual({ user: null });
    expect(parseSetCookie(res, SESSION_COOKIE)?.value).toBe('');
  });

  it('suspending a user ends their existing session (401 on protected routes)', async () => {
    const { agent, user } = await signedInAgent(app, db);
    await agent.patch('/api/users/me').send({ fullName: 'Still Here' }).expect(200);

    await db.query(
      `UPDATE users SET status = 'suspended', token_version = token_version + 1 WHERE id = $1`,
      [user.id],
    );
    const res = await agent.patch('/api/users/me').send({ fullName: 'Gone' }).expect(401);
    expect(res.body).toEqual({ error: 'Please sign in to continue.', code: 'UNAUTHORIZED' });
    expect((await agent.get('/api/auth/me')).body).toEqual({ user: null });
  });

  it('a suspended status alone also ends the session, even with the same token version', async () => {
    const { agent, user } = await signedInAgent(app, db);
    await db.query(`UPDATE users SET status = 'suspended' WHERE id = $1`, [user.id]);
    await agent.patch('/api/users/me').send({ fullName: 'Gone' }).expect(401);
  });

  it('a deleted user is signed out', async () => {
    const { agent, user } = await signedInAgent(app, db);
    await db.query('DELETE FROM users WHERE id = $1', [user.id]);
    expect((await agent.get('/api/auth/me').expect(200)).body).toEqual({ user: null });
  });
});

describe('requireRole', () => {
  const guarded = express();
  guarded.use(cookieParser());
  guarded.use(attachUser);
  guarded.get('/dealer-only', requireRole('dealer'), (_req, res) => res.json({ ok: true }));
  guarded.get('/staff', requireRole('dealer', 'admin'), (_req, res) => res.json({ ok: true }));
  guarded.use(errorHandler);

  const cookieFor = async (role) => `${SESSION_COOKIE}=${await sessionToken({ role })}`;

  it('401 for guests', async () => {
    const res = await agentFor(guarded).get('/dealer-only').expect(401);
    expect(res.body.code).toBe('UNAUTHORIZED');
  });

  it('403 for the wrong role', async () => {
    const cookie = await cookieFor('customer');
    const res = await agentFor(guarded).get('/dealer-only').set('Cookie', cookie).expect(403);
    expect(res.body).toEqual({ error: 'You do not have access to this.', code: 'FORBIDDEN' });
  });

  it('200 for an allowed role, including any of several', async () => {
    const dealer = await cookieFor('dealer');
    await agentFor(guarded).get('/dealer-only').set('Cookie', dealer).expect(200);
    const admin = await cookieFor('admin');
    await agentFor(guarded).get('/staff').set('Cookie', admin).expect(200);
    await agentFor(guarded).get('/dealer-only').set('Cookie', admin).expect(403);
  });
});
