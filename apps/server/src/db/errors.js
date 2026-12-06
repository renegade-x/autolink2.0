/**
 * Maps PostgreSQL errors raised by constraints to AppErrors (ARCHITECTURE 6.3).
 * Messages are written for users; SQL and constraint internals never leave the server.
 */
import { conflict, notFound, unprocessable } from '../lib/AppError.js';

export const PG_CODES = Object.freeze({
  UNIQUE_VIOLATION: '23505',
  EXCLUSION_VIOLATION: '23P01',
  FOREIGN_KEY_VIOLATION: '23503',
  CHECK_VIOLATION: '23514',
});

/** Shown for a booking clash, whether the service or the exclusion constraint finds it. */
export const BOOKING_OVERLAP_MESSAGE =
  'Those dates were just booked. Please choose different dates.';

/** Friendlier messages for constraints users can actually hit. */
const CONSTRAINT_ERRORS = Object.freeze({
  users_email_key: { code: 'DUPLICATE', message: 'An account with this email already exists.' },
  bookings_no_overlap: {
    code: 'BOOKING_OVERLAP',
    message: BOOKING_OVERLAP_MESSAGE,
  },
  availability_blocks_no_overlap: {
    code: 'BLACKOUT_OVERLAP',
    message: 'These dates overlap another blocked period for this car.',
  },
  reviews_booking_id_key: {
    code: 'DUPLICATE',
    message: 'You have already reviewed this trip.',
  },
});

/**
 * @param {unknown} error
 * @returns {error is { code: string, constraint?: string, detail?: string }}
 */
function isPgError(error) {
  return typeof error === 'object' && error !== null && typeof error.code === 'string';
}

/**
 * Converts a constraint error into an AppError; returns null for anything else
 * (connection failures, syntax errors) so those stay 500s.
 * @param {unknown} error
 * @returns {import('../lib/AppError.js').AppError | null}
 */
export function mapDbError(error) {
  if (!isPgError(error)) return null;
  const known = error.constraint ? CONSTRAINT_ERRORS[error.constraint] : undefined;

  switch (error.code) {
    case PG_CODES.UNIQUE_VIOLATION:
      return conflict(known?.message ?? 'This already exists.', known?.code ?? 'DUPLICATE');
    case PG_CODES.EXCLUSION_VIOLATION:
      return conflict(
        known?.message ?? CONSTRAINT_ERRORS.bookings_no_overlap.message,
        known?.code ?? 'BOOKING_OVERLAP',
      );
    case PG_CODES.FOREIGN_KEY_VIOLATION:
      // "is still referenced" = deleting something in use; otherwise the target is missing.
      return error.detail?.includes('is still referenced')
        ? conflict('This is still in use and cannot be removed.', 'IN_USE')
        : notFound('A related record was not found.');
    case PG_CODES.CHECK_VIOLATION:
      return unprocessable(known?.message ?? 'Some values are not allowed.');
    default:
      return null;
  }
}
