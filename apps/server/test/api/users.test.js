import { existsSync } from 'node:fs';
import { readFile, rm } from 'node:fs/promises';
import path from 'node:path';

import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../../src/app.js';
import { getEnv } from '../../src/config/env.js';
import { truncateAllTables } from '../../src/db/migrate.js';
import { closePool } from '../../src/db/pool.js';
import { SESSION_COOKIE } from '../../src/lib/session.js';
import { createAdminAccount } from '../../src/modules/users/index.js';
import { agentFor, parseSetCookie, signedInAgent, TEST_PASSWORD } from '../helpers/api.js';
import { connectTestDb } from '../helpers/db.js';

const app = createApp();
const uploadDir = getEnv().UPLOAD_DIR;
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
  await rm(uploadDir, { recursive: true, force: true });
});

describe('PATCH /api/users/me', () => {
  it('401 for guests', async () => {
    await agentFor(app).patch('/api/users/me').send({ fullName: 'Ali Khan' }).expect(401);
  });

  it('updates name and phone (normalised)', async () => {
    const { agent } = await signedInAgent(app, db);
    const res = await agent
      .patch('/api/users/me')
      .send({ fullName: '  Hamza Qureshi ', phone: '0321 765-4321' })
      .expect(200);
    expect(res.body.user).toMatchObject({ fullName: 'Hamza Qureshi', phone: '03217654321' });
  });

  it('keeps the phone when omitted and clears it when empty', async () => {
    const { agent } = await signedInAgent(app, db, { phone: '+923001112222' });
    const kept = await agent.patch('/api/users/me').send({ fullName: 'New Name' }).expect(200);
    expect(kept.body.user.phone).toBe('+923001112222');
    const cleared = await agent
      .patch('/api/users/me')
      .send({ fullName: 'New Name', phone: '' })
      .expect(200);
    expect(cleared.body.user.phone).toBeNull();
  });

  it('ignores fields users may not change (role, email, status)', async () => {
    const { agent, user } = await signedInAgent(app, db);
    const res = await agent
      .patch('/api/users/me')
      .send({ fullName: 'Sneaky User', role: 'admin', email: 'x@y.pk', status: 'active' })
      .expect(200);
    expect(res.body.user).toMatchObject({ role: 'customer', email: user.email });
  });

  it('422 with field details', async () => {
    const { agent } = await signedInAgent(app, db);
    const res = await agent.patch('/api/users/me').send({ fullName: 'A', phone: '12' }).expect(422);
    expect(res.body.details.map((d) => d.path)).toEqual(['fullName', 'phone']);
  });
});

describe('PATCH /api/users/me/password', () => {
  const change = (agent, body) => agent.patch('/api/users/me/password').send(body);

  it('422 on the currentPassword field when it is wrong', async () => {
    const { agent } = await signedInAgent(app, db);
    const res = await change(agent, {
      currentPassword: 'Wrong12345',
      newPassword: 'NewPass2027',
    }).expect(422);
    expect(res.body.details).toEqual([
      { path: 'currentPassword', message: 'Your current password is not correct.' },
    ]);
  });

  it('422 when the new password breaks the rules or equals the current one', async () => {
    const { agent } = await signedInAgent(app, db);
    const weak = await change(agent, {
      currentPassword: TEST_PASSWORD,
      newPassword: 'short1',
    }).expect(422);
    expect(weak.body.details[0].path).toBe('newPassword');
    const same = await change(agent, {
      currentPassword: TEST_PASSWORD,
      newPassword: TEST_PASSWORD,
    }).expect(422);
    expect(same.body.details[0].message).toBe('Choose a password different from your current one.');
  });

  it('ends other sessions, keeps this one, and swaps the password', async () => {
    const { agent, user } = await signedInAgent(app, db, {}, { remember: true });
    const otherDevice = agentFor(app);
    await otherDevice
      .post('/api/auth/login')
      .send({ email: user.email, password: TEST_PASSWORD })
      .expect(200);

    const res = await change(agent, {
      currentPassword: TEST_PASSWORD,
      newPassword: 'NewPass2027',
    }).expect(200);
    // The fresh cookie keeps "remember me".
    expect(parseSetCookie(res, SESSION_COOKIE)['max-age']).toBeDefined();

    expect((await agent.get('/api/auth/me')).body.user.id).toBe(user.id);
    expect((await otherDevice.get('/api/auth/me')).body).toEqual({ user: null });
    await otherDevice.patch('/api/users/me').send({ fullName: 'Old Session' }).expect(401);

    await agentFor(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: TEST_PASSWORD })
      .expect(401);
    await agentFor(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'NewPass2027' })
      .expect(200);
  });
});

describe('POST /api/users/me/avatar', () => {
  const png = (width = 600, height = 400) =>
    sharp({ create: { width, height, channels: 3, background: '#D9B26A' } })
      .png()
      .toBuffer();
  const fileFor = (url) => path.join(uploadDir, url.replace('/uploads/', ''));

  it('401 for guests', async () => {
    await agentFor(app)
      .post('/api/users/me/avatar')
      .attach('avatar', await png(), 'me.png')
      .expect(401);
  });

  it('stores a 256 px square WebP, served from /uploads, and deletes the previous one', async () => {
    const { agent, user } = await signedInAgent(app, db);
    const first = await agent
      .post('/api/users/me/avatar')
      .attach('avatar', await png(), 'me.png')
      .expect(200);
    const url = first.body.user.avatarUrl;
    // Read through a buffer: sharp keeps files opened by path open, which locks them on Windows.
    expect(url).toMatch(new RegExp(`^/uploads/avatars/${user.id}/[0-9a-f-]{36}\\.webp$`));
    expect(await sharp(await readFile(fileFor(url))).metadata()).toMatchObject({
      format: 'webp',
      width: 256,
      height: 256,
    });

    const served = await agentFor(app).get(url).expect(200);
    expect(served.headers['cache-control']).toContain('immutable');

    const second = await agent
      .post('/api/users/me/avatar')
      .attach('avatar', await png(300, 900), 'portrait.png')
      .expect(200);
    expect(second.body.user.avatarUrl).not.toBe(url);
    expect(existsSync(fileFor(url))).toBe(false);
    expect(existsSync(fileFor(second.body.user.avatarUrl))).toBe(true);
  });

  it('422 when no file is sent', async () => {
    const { agent } = await signedInAgent(app, db);
    const res = await agent.post('/api/users/me/avatar').expect(422);
    expect(res.body.details).toEqual([{ path: 'avatar', message: 'Choose an image to upload.' }]);
  });

  it('checks the content, not the name: a text file called .png is rejected', async () => {
    const { agent } = await signedInAgent(app, db);
    const res = await agent
      .post('/api/users/me/avatar')
      .attach('avatar', Buffer.from('<script>alert(1)</script>'), {
        filename: 'evil.png',
        contentType: 'image/png',
      })
      .expect(422);
    expect(res.body.details[0].message).toBe('Use a JPG, PNG, WebP or AVIF image.');
  });

  it('422 for files over 10 MB', async () => {
    const { agent } = await signedInAgent(app, db);
    const res = await agent
      .post('/api/users/me/avatar')
      .attach('avatar', Buffer.alloc(10 * 1024 * 1024 + 1), 'huge.png')
      .expect(422);
    expect(res.body.details).toEqual([
      { path: 'avatar', message: 'Images must be 10 MB or smaller.' },
    ]);
  });

  it('422 for a file in the wrong field', async () => {
    const { agent } = await signedInAgent(app, db);
    await agent
      .post('/api/users/me/avatar')
      .attach('photo', await png(), 'me.png')
      .expect(422);
  });
});

describe('createAdminAccount (npm run admin:create, S1)', () => {
  const details = {
    fullName: 'Sana Iqbal',
    email: 'Sana@AutoLink.test',
    password: 'long-enough-pw-1',
  };

  it('creates an admin who can sign in', async () => {
    const admin = await createAdminAccount(details);
    expect(admin).toMatchObject({ role: 'admin', email: 'sana@autolink.test' });
    await agentFor(app)
      .post('/api/auth/login')
      .send({ email: details.email, password: details.password })
      .expect(200);
  });

  it('asks admins for 12+ characters', async () => {
    await expect(createAdminAccount({ ...details, password: 'short-pw-1' })).rejects.toMatchObject({
      status: 422,
      details: [{ path: 'password', message: 'Admin passwords must be at least 12 characters.' }],
    });
  });

  it('refuses an email that is already taken', async () => {
    await createAdminAccount(details);
    // The script maps this through mapDbError, like the API's error handler (409).
    await expect(createAdminAccount(details)).rejects.toMatchObject({ code: '23505' });
  });
});
