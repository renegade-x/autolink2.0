/**
 * Expected errors with an HTTP status and a stable machine-readable code
 * (ARCHITECTURE 6.3). The central errorHandler turns them into
 * `{ error, code, details }` responses.
 */

/** @typedef {{ path: string, message: string }} ErrorDetail */

export class AppError extends Error {
  /**
   * @param {number} status HTTP status
   * @param {string} code stable code, e.g. 'BOOKING_OVERLAP'
   * @param {string} message shown to the user as written
   * @param {ErrorDetail[] | Record<string, unknown>} [details]
   */
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** @param {unknown} error @returns {error is AppError} */
export const isAppError = (error) => error instanceof AppError;

export const badRequest = (message, details, code = 'BAD_REQUEST') =>
  new AppError(400, code, message, details);

export const unauthorized = (message = 'Please sign in to continue.', code = 'UNAUTHORIZED') =>
  new AppError(401, code, message);

export const forbidden = (message = 'You do not have access to this.', code = 'FORBIDDEN') =>
  new AppError(403, code, message);

export const notFound = (message = 'Not found.', code = 'NOT_FOUND') =>
  new AppError(404, code, message);

export const conflict = (message, code = 'CONFLICT', details) =>
  new AppError(409, code, message, details);

export const unprocessable = (message, details, code = 'VALIDATION_ERROR') =>
  new AppError(422, code, message, details);

export const serviceUnavailable = (message, code = 'SERVICE_UNAVAILABLE') =>
  new AppError(503, code, message);
