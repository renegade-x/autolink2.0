import { describe, expect, it } from 'vitest';

import { mapDbError } from '../../src/db/errors.js';

const pgError = (code, extra = {}) =>
  Object.assign(new Error('raw SQL message'), { code, ...extra });

describe('mapDbError', () => {
  it.each([
    [
      pgError('23505', { constraint: 'users_email_key' }),
      409,
      'DUPLICATE',
      'An account with this email already exists.',
    ],
    [pgError('23505', { constraint: 'something_else' }), 409, 'DUPLICATE', 'This already exists.'],
    [
      pgError('23P01', { constraint: 'bookings_no_overlap' }),
      409,
      'BOOKING_OVERLAP',
      'Those dates were just booked. Please choose different dates.',
    ],
    [
      pgError('23P01', { constraint: 'availability_blocks_no_overlap' }),
      409,
      'BLACKOUT_OVERLAP',
      'These dates overlap another blocked period for this car.',
    ],
    [
      pgError('23503', { detail: 'Key (id)=(1) is still referenced from table "bookings".' }),
      409,
      'IN_USE',
      'This is still in use and cannot be removed.',
    ],
    [
      pgError('23503', { detail: 'Key (vehicle_id)=(1) is not present in table "vehicles".' }),
      404,
      'NOT_FOUND',
      'A related record was not found.',
    ],
    [pgError('23514'), 422, 'VALIDATION_ERROR', 'Some values are not allowed.'],
  ])('maps %s', (error, status, code, message) => {
    expect(mapDbError(error)).toMatchObject({ status, code, message });
  });

  it.each([
    ['a syntax error', pgError('42601')],
    ['a connection error', Object.assign(new Error('refused'), { code: 'ECONNREFUSED' })],
    ['a plain error', new Error('boom')],
    ['a non-error', 'boom'],
    ['null', null],
  ])('leaves %s alone', (_label, error) => {
    expect(mapDbError(error)).toBeNull();
  });
});
