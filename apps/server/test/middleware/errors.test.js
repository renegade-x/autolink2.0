/**
 * The validate middleware and errorHandler on a small app with dummy routes,
 * so the response shapes are pinned down before real modules use them.
 */
import { uuidParams } from '@autolink/shared';
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { conflict } from '../../src/lib/AppError.js';
import { errorHandler } from '../../src/middleware/errorHandler.js';
import { validate } from '../../src/middleware/validate.js';

const bodySchema = z.object({
  email: z.email('Enter a valid email.'),
  name: z.string().trim().min(2, 'Name must be at least 2 characters.'),
});
const querySchema = z.object({ page: z.coerce.number().int().min(1).default(1) });

function buildApp() {
  const app = express();
  app.use(express.json());
  app.post('/things', validate({ body: bodySchema }), (req, res) => res.json(req.body));
  app.get('/things', validate({ query: querySchema }), (req, res) => res.json(req.query));
  app.get('/things/:id', validate({ params: uuidParams('id') }), (req, res) =>
    res.json(req.params),
  );
  app.get('/boom', () => {
    const error = new Error('relation "users" does not exist at SELECT * FROM users');
    error.stack = 'Error: secret\n    at /srv/app/secret.js:1:1';
    throw error;
  });
  app.get('/async-boom', async () => {
    throw new TypeError('cannot read x of undefined');
  });
  app.get('/taken', () => {
    throw conflict('Those dates were just booked.', 'BOOKING_OVERLAP');
  });
  app.get('/db-overlap', () => {
    throw Object.assign(new Error('conflicting key value violates exclusion constraint'), {
      code: '23P01',
      constraint: 'bookings_no_overlap',
    });
  });
  app.use(errorHandler);
  return app;
}

const app = buildApp();

describe('validate', () => {
  it('422 lists every invalid field with path and message', async () => {
    const res = await request(app).post('/things').send({ email: 'nope', name: 'A' }).expect(422);
    expect(res.body).toEqual({
      error: 'Please check the highlighted fields.',
      code: 'VALIDATION_ERROR',
      details: [
        { path: 'email', message: 'Enter a valid email.' },
        { path: 'name', message: 'Name must be at least 2 characters.' },
      ],
    });
  });

  it('passes the parsed body on (trimmed, unknown keys stripped)', async () => {
    const res = await request(app)
      .post('/things')
      .send({ email: 'a@b.pk', name: '  Ali  ', role: 'admin' })
      .expect(200);
    expect(res.body).toEqual({ email: 'a@b.pk', name: 'Ali' });
  });

  it('treats a missing body as empty and reports required fields', async () => {
    const res = await request(app).post('/things').expect(422);
    expect(res.body.details.map((d) => d.path)).toEqual(['email', 'name']);
  });

  it('coerces and defaults the query', async () => {
    expect((await request(app).get('/things?page=3').expect(200)).body).toEqual({ page: 3 });
    expect((await request(app).get('/things').expect(200)).body).toEqual({ page: 1 });
    await request(app).get('/things?page=0').expect(422);
  });

  it('answers 404 for a malformed id instead of 422 or 500', async () => {
    const res = await request(app).get('/things/not-a-uuid').expect(404);
    expect(res.body).toEqual({ error: 'Not found.', code: 'NOT_FOUND' });
    await request(app).get(`/things/${crypto.randomUUID()}`).expect(200);
  });
});

describe('errorHandler', () => {
  it.each(['/boom', '/async-boom'])('%s → generic 500 that leaks nothing', async (url) => {
    const res = await request(app).get(url).expect(500);
    expect(res.body).toEqual({
      error: 'Something went wrong on our side. Please try again.',
      code: 'INTERNAL_ERROR',
    });
    expect(res.text).not.toMatch(/secret|relation|SELECT|stack|undefined|at \//);
  });

  it('sends AppError messages as written', async () => {
    const res = await request(app).get('/taken').expect(409);
    expect(res.body).toEqual({ error: 'Those dates were just booked.', code: 'BOOKING_OVERLAP' });
  });

  it('maps database constraint errors', async () => {
    const res = await request(app).get('/db-overlap').expect(409);
    expect(res.body.code).toBe('BOOKING_OVERLAP');
    expect(res.text).not.toContain('exclusion');
  });
});
