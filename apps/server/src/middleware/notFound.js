import { notFound as notFoundError } from '../lib/AppError.js';

/**
 * Any request no route handled: JSON 404 through the errorHandler.
 * @type {import('express').RequestHandler}
 */
export function notFound(_req, _res, next) {
  next(notFoundError('This endpoint does not exist.'));
}
