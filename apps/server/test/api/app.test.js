import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import request from 'supertest';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../../src/app.js';
import { getEnv } from '../../src/config/env.js';
import { closePool, getPool } from '../../src/db/pool.js';

const app = createApp();

afterEach(() => {
  vi.restoreAllMocks();
});
afterAll(async () => {
  await closePool();
});

describe('GET /api/health', () => {
  it('answers ok without touching the database', async () => {
    const spy = vi.spyOn(getPool(), 'query');
    const res = await request(app).get('/api/health').expect(200);
    expect(res.body).toEqual({ status: 'ok' });
    expect(res.headers['cache-control']).toBe('no-store');
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('GET /api/ready', () => {
  it('is ready when PostgreSQL answers', async () => {
    const res = await request(app).get('/api/ready').expect(200);
    expect(res.body).toEqual({ status: 'ok', database: 'ok' });
  });

  it('answers 503 NOT_READY, without internals, when PostgreSQL is unreachable', async () => {
    vi.spyOn(getPool(), 'query').mockRejectedValueOnce(
      Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:5432'), { code: 'ECONNREFUSED' }),
    );
    const res = await request(app).get('/api/ready').expect(503);
    expect(res.body).toEqual({
      error: 'The service is not ready. Please try again shortly.',
      code: 'NOT_READY',
    });
  });

  it('recovers once PostgreSQL answers again', async () => {
    vi.spyOn(getPool(), 'query').mockRejectedValueOnce(new Error('down'));
    await request(app).get('/api/ready').expect(503);
    await request(app).get('/api/ready').expect(200);
  });
});

describe('not found', () => {
  it.each(['/api/nope', '/api/health/extra', '/nope'])('GET %s → JSON 404', async (url) => {
    const res = await request(app).get(url).expect(404).expect('Content-Type', /json/);
    expect(res.body).toEqual({ error: 'This endpoint does not exist.', code: 'NOT_FOUND' });
  });

  it('wrong method on an existing path → 404', async () => {
    await request(app).post('/api/health').expect(404);
  });
});

describe('request pipeline', () => {
  it('gives every response a request id', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('keeps a safe incoming request id and replaces an unsafe one', async () => {
    const kept = await request(app).get('/api/health').set('X-Request-Id', 'lb-123_abc');
    expect(kept.headers['x-request-id']).toBe('lb-123_abc');
    const replaced = await request(app).get('/api/health').set('X-Request-Id', 'bad id<script>');
    expect(replaced.headers['x-request-id']).not.toContain('<');
  });

  it('sets security headers and the CSP', async () => {
    const res = await request(app).get('/api/health');
    const csp = res.headers['content-security-policy'];
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("img-src 'self' blob: data:");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('rejects malformed JSON with 400 INVALID_JSON', async () => {
    const res = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"email": ')
      .expect(400);
    expect(res.body).toEqual({
      error: 'The request body is not valid JSON.',
      code: 'INVALID_JSON',
    });
  });

  it('rejects JSON bodies over 100 kB with 413', async () => {
    const res = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ text: 'x'.repeat(101 * 1024) }))
      .expect(413);
    expect(res.body.code).toBe('PAYLOAD_TOO_LARGE');
  });
});

describe('production: built client', () => {
  const dist = mkdtempSync(path.join(tmpdir(), 'autolink-dist-'));
  mkdirSync(path.join(dist, 'assets'));
  // Over the 1 kB compression threshold, so gzip can be checked.
  const html = `<!doctype html><title>AutoLink</title><main>${'AutoLink '.repeat(200)}</main>`;
  writeFileSync(path.join(dist, 'index.html'), html);
  writeFileSync(
    path.join(dist, 'home.html'),
    html.replace('</title>', '</title><link rel="preload">'),
  );
  writeFileSync(path.join(dist, 'assets', 'app-abc123.js'), 'console.log(1)');
  const prodApp = createApp({ env: { ...getEnv(), isProduction: true }, clientDist: dist });

  afterAll(() => rmSync(dist, { recursive: true, force: true }));

  it('serves index.html for client routes so reloads work', async () => {
    const res = await request(prodApp)
      .get('/cars/some-id')
      .set('Accept', 'text/html')
      .expect(200)
      .expect('Content-Type', /html/);
    expect(res.text).toContain('<title>AutoLink</title>');
    expect(res.headers['cache-control']).toBe('no-cache');
  });

  it('sends the home page with its photo preload, and other pages without it', async () => {
    const home = await request(prodApp).get('/?city=Lahore').set('Accept', 'text/html').expect(200);
    expect(home.text).toContain('<link rel="preload">');
    expect(home.headers['cache-control']).toBe('no-cache');
    const other = await request(prodApp).get('/cars').set('Accept', 'text/html').expect(200);
    expect(other.text).not.toContain('preload');
  });

  it('gzips responses for clients that accept it', async () => {
    const res = await request(prodApp)
      .get('/')
      .set('Accept', 'text/html')
      .set('Accept-Encoding', 'gzip')
      .expect(200);
    expect(res.headers['content-encoding']).toBe('gzip');
  });

  it('caches hashed assets forever', async () => {
    const res = await request(prodApp).get('/assets/app-abc123.js').expect(200);
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
  });

  it('still answers unknown API paths with JSON 404', async () => {
    await request(prodApp)
      .get('/api/nope')
      .set('Accept', 'text/html')
      .expect(404)
      .expect('Content-Type', /json/);
  });

  it('answers a missing upload or asset with 404, not the client page', async () => {
    // Browsers send Accept: */* for images and scripts, which also accepts HTML.
    for (const url of ['/uploads/vehicles/gone/photo-400.webp', '/assets/old-123.js']) {
      const res = await request(prodApp).get(url).set('Accept', '*/*').expect(404);
      expect(res.headers['content-type']).not.toMatch(/html/);
    }
  });

  it('does not serve the client in development', async () => {
    const devApp = createApp({ env: { ...getEnv(), isProduction: false }, clientDist: dist });
    await request(devApp).get('/cars/some-id').set('Accept', 'text/html').expect(404);
  });
});

describe('trust proxy (S2)', () => {
  it('believes X-Forwarded-For only from as many proxies as TRUST_PROXY says', () => {
    /** Express's compiled check: is the hop at `index` a proxy we trust? */
    const trusts = (trustProxy, index) =>
      createApp({ env: { ...getEnv(), trustProxy } }).get('trust proxy fn')('10.0.0.1', index);
    expect(trusts(0, 0)).toBe(false);
    expect(trusts(1, 0)).toBe(true);
    expect(trusts(1, 1)).toBe(false);
    expect(trusts(2, 1)).toBe(true);
  });
});
