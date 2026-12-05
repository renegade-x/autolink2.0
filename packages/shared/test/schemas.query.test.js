import { randomUUID } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import {
  adminUserStatusSchema,
  adminUsersQuerySchema,
  adminVehiclesQuerySchema,
  availabilityQuerySchema,
  calendarQuerySchema,
  compareQuerySchema,
  dealerBookingsQuerySchema,
  dealerReviewsQuerySchema,
  earningsQuerySchema,
  uuidParams,
  vehicleSearchQuerySchema,
} from '../src/schemas/index.js';
import { TODAY, expectInvalidAt, expectValid, useFixedNow } from './helpers.js';

describe('vehicleSearchQuerySchema', () => {
  useFixedNow();

  it('fills defaults for an empty query', () => {
    expect(expectValid(vehicleSearchQuerySchema, {})).toMatchObject({
      sort: 'recommended',
      page: 1,
      pageSize: 12,
    });
  });

  it('treats empty values as not given', () => {
    const output = expectValid(vehicleSearchQuerySchema, {
      city: '',
      from: '',
      to: '',
      sort: '',
      page: '',
    });
    expect(output.city).toBeUndefined();
    expect(output.sort).toBe('recommended');
  });

  it('coerces query strings', () => {
    const output = expectValid(vehicleSearchQuerySchema, {
      city: 'Karachi',
      from: TODAY,
      to: '2026-12-12',
      driver: 'driver',
      category: 'suv,sedan',
      transmission: ['automatic'],
      fuel: ['petrol', 'hybrid,petrol'],
      seatsMin: '5',
      priceMin: '5000',
      priceMax: '20000',
      features: 'bluetooth,child-seat',
      instantBook: 'false',
      sort: 'price_asc',
      page: '2',
      pageSize: '24',
    });
    expect(output).toEqual({
      city: 'Karachi',
      from: TODAY,
      to: '2026-12-12',
      driver: 'driver',
      category: ['suv', 'sedan'],
      transmission: ['automatic'],
      fuel: ['petrol', 'hybrid'],
      seatsMin: 5,
      priceMin: 5000,
      priceMax: 20000,
      features: ['bluetooth', 'child-seat'],
      instantBook: false,
      sort: 'price_asc',
      page: 2,
      pageSize: 24,
    });
  });

  it.each([
    [{ category: 'boat' }, 'category.0'],
    [{ sort: 'cheapest' }, 'sort'],
    [{ page: '0' }, 'page'],
    [{ pageSize: '49' }, 'pageSize'],
    [{ seatsMin: '1' }, 'seatsMin'],
    [{ priceMin: '999' }, 'priceMin'],
    [{ priceMax: 'lots' }, 'priceMax'],
    [{ instantBook: 'maybe' }, 'instantBook'],
    [{ city: 'Quetta' }, 'city'],
    [{ features: 'Air Con' }, 'features.0'],
    [{ driver: 'chauffeur' }, 'driver'],
  ])('rejects %o', (query, path) => {
    expectInvalidAt(vehicleSearchQuerySchema, query, path);
  });

  it('needs both dates or neither', () => {
    expectInvalidAt(vehicleSearchQuerySchema, { from: TODAY }, 'to');
    expectInvalidAt(vehicleSearchQuerySchema, { to: TODAY }, 'from');
  });

  it('applies trip rules to the dates', () => {
    expectInvalidAt(vehicleSearchQuerySchema, { from: '2026-12-09', to: TODAY }, 'from');
    expectValid(vehicleSearchQuerySchema, { from: TODAY, to: '2027-01-08' }); // 30 days
    expectInvalidAt(vehicleSearchQuerySchema, { from: TODAY, to: '2027-01-09' }, 'to'); // 31 days
  });

  it('rejects a minimum price above the maximum', () => {
    expectInvalidAt(vehicleSearchQuerySchema, { priceMin: '20000', priceMax: '5000' }, 'priceMax');
  });
});

describe('compareQuerySchema (2 to 3 cars)', () => {
  const [a, b, c, d] = Array.from({ length: 4 }, () => randomUUID());

  it.each([
    [`${a},${b}`, [a, b]],
    [`${a},${b},${c}`, [a, b, c]],
    [
      [a, b],
      [a, b],
    ],
  ])('accepts %s', (ids, expected) => {
    expect(expectValid(compareQuerySchema, { ids }).ids).toEqual(expected);
  });

  it.each([
    ['one car', a],
    ['four cars', `${a},${b},${c},${d}`],
    ['the same car twice', `${a},${a}`],
    ['nothing', undefined],
    ['a bad id', `${a},nope`],
  ])('rejects %s', (_label, ids) => {
    expect(compareQuerySchema.safeParse({ ids }).success).toBe(false);
  });
});

describe('date range queries', () => {
  it('availability allows up to 120 days', () => {
    expectValid(availabilityQuerySchema, { from: '2026-12-01', to: '2027-03-30' });
    expectInvalidAt(availabilityQuerySchema, { from: '2026-12-01', to: '2027-03-31' }, 'to');
  });

  it('calendar allows up to 62 days', () => {
    expectValid(calendarQuerySchema, { from: '2026-12-01', to: '2027-01-31' });
    expectInvalidAt(calendarQuerySchema, { from: '2026-12-01', to: '2027-02-01' }, 'to');
  });

  it('earnings default to monthly grouping and allow a year', () => {
    expect(expectValid(earningsQuerySchema, { from: '2026-01-01', to: '2026-12-31' }).groupBy).toBe(
      'month',
    );
    expectInvalidAt(
      earningsQuerySchema,
      { from: '2026-01-01', to: '2026-12-31', groupBy: 'day' },
      'groupBy',
    );
    expectInvalidAt(earningsQuerySchema, { from: '2026-01-01' }, 'to');
  });

  it('dealer bookings filter accepts optional dates in order', () => {
    expectValid(dealerBookingsQuerySchema, { status: 'pending', vehicleId: randomUUID() });
    expectInvalidAt(dealerBookingsQuerySchema, { from: '2026-12-10', to: '2026-12-01' }, 'to');
    expectInvalidAt(dealerBookingsQuerySchema, { status: 'lost' }, 'status');
  });

  it('dealer reviews filter by score 1-5', () => {
    expect(expectValid(dealerReviewsQuerySchema, { rating: '4' }).rating).toBe(4);
    expectInvalidAt(dealerReviewsQuerySchema, { rating: '6' }, 'rating');
  });
});

describe('admin queries', () => {
  it('limits the search text and checks filters', () => {
    expectValid(adminUsersQuerySchema, { q: 'prestige', role: 'dealer', status: 'active' });
    expectInvalidAt(adminUsersQuerySchema, { q: 'a'.repeat(101) }, 'q');
    expectInvalidAt(adminUsersQuerySchema, { role: 'owner' }, 'role');
    expectInvalidAt(adminVehiclesQuerySchema, { status: 'sold' }, 'status');
  });

  it('sets a user active or suspended', () => {
    expectValid(adminUserStatusSchema, { status: 'suspended' });
    expectInvalidAt(adminUserStatusSchema, { status: 'deleted' }, 'status');
  });
});

describe('uuidParams', () => {
  it('validates every named param', () => {
    const schema = uuidParams('id', 'imageId');
    expectValid(schema, { id: randomUUID(), imageId: randomUUID() });
    expectInvalidAt(schema, { id: randomUUID(), imageId: '42' }, 'imageId');
  });
});
