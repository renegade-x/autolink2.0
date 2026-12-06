import { idempotencyKeySchema } from '@autolink/shared';

import { unprocessable } from '../lib/AppError.js';

const HEADER = 'Idempotency-Key';

/**
 * Reads the Idempotency-Key header into req.idempotencyKey (ARCHITECTURE 9.1).
 * A missing or malformed key is a 422 on the `idempotencyKey` path.
 * @type {import('express').RequestHandler}
 */
export function requireIdempotencyKey(req, _res, next) {
  const result = idempotencyKeySchema.safeParse(req.get(HEADER));
  if (!result.success) {
    throw unprocessable('Please check the highlighted fields.', [
      { path: 'idempotencyKey', message: `Send a UUID in the ${HEADER} header.` },
    ]);
  }
  req.idempotencyKey = result.data;
  next();
}
