import { mapDbError } from '../db/errors.js';
import { AppError, isAppError } from '../lib/AppError.js';
import { logger } from '../lib/logger.js';

const INTERNAL_MESSAGE = 'Something went wrong on our side. Please try again.';

/** Errors raised by express.json() before any route runs. */
const BODY_PARSER_ERRORS = Object.freeze({
  'entity.parse.failed': () =>
    new AppError(400, 'INVALID_JSON', 'The request body is not valid JSON.'),
  'entity.too.large': () => new AppError(413, 'PAYLOAD_TOO_LARGE', 'The request is too large.'),
  'encoding.unsupported': () =>
    new AppError(415, 'UNSUPPORTED_ENCODING', 'The request encoding is not supported.'),
});

/**
 * Turns anything thrown into an AppError. Unknown errors become a generic 500
 * whose message never reaches the client.
 * @param {unknown} error
 * @returns {AppError}
 */
export function toAppError(error) {
  if (isAppError(error)) return error;
  const fromDb = mapDbError(error);
  if (fromDb) return fromDb;
  const fromParser = BODY_PARSER_ERRORS[error?.type];
  if (fromParser) return fromParser();
  return new AppError(500, 'INTERNAL_ERROR', INTERNAL_MESSAGE);
}

/**
 * The only place that writes error responses: `{ error, code, details? }`.
 * Stack traces, SQL and internal messages are logged, never sent (CLAUDE.md 6).
 * @type {import('express').ErrorRequestHandler}
 */
export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    next(error);
    return;
  }
  const appError = toAppError(error);
  if (appError.status >= 500) {
    // req.log already carries the request id; the plain logger is for apps without pino-http.
    (req.log ?? logger).error({ err: error, requestId: req.id }, 'Request failed');
  }

  const body = { error: appError.message, code: appError.code };
  if (appError.details !== undefined) body.details = appError.details;
  res.status(appError.status).json(body);
}
