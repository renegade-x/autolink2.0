import { randomUUID } from 'node:crypto';

export const REQUEST_ID_HEADER = 'X-Request-Id';

/** Accept an upstream id (proxy, load balancer) only if it is short and plain. */
const SAFE_ID = /^[A-Za-z0-9._-]{1,64}$/;

/**
 * Gives every request an id (`req.id`), echoed in the response header and on
 * every log line, so a user-reported error can be found in the logs.
 * @type {import('express').RequestHandler}
 */
export function requestId(req, res, next) {
  const incoming = req.get(REQUEST_ID_HEADER);
  req.id = incoming && SAFE_ID.test(incoming) ? incoming : randomUUID();
  res.set(REQUEST_ID_HEADER, req.id);
  next();
}
