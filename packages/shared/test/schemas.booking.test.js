import { randomUUID } from 'node:crypto';

import { describe, expect, it, vi } from 'vitest';

import { LIMITS } from '../src/constants.js';
import {
  blackoutSchema,
  bookingCreateSchema,
  bookingListQuerySchema,
  bookingStatusChangeSchema,
  cardSchema,
  idempotencyKeySchema,
  passesLuhn,
  quoteRequestSchema,
  reviewCreateSchema,
  reviewReplySchema,
} from '../src/schemas/index.js';
import {
  TODAY,
  expectInvalidAt,
  expectValid,
  itChecksIntBoundaries,
  useFixedNow,
} from './helpers.js';

const vehicleId = randomUUID();
const trip = { vehicleId, from: '2026-12-11', to: '2026-12-13' };

describe('quoteRequestSchema (rental length and dates)', () => {
  useFixedNow();

  it('accepts a trip from today (Karachi) and defaults to self-drive', () => {
    expect(expectValid(quoteRequestSchema, { ...trip, from: TODAY, to: TODAY }).withDriver).toBe(
      false,
    );
  });

  it('rejects a pickup date in the past', () => {
    expect(expectInvalidAt(quoteRequestSchema, { ...trip, from: '2026-12-09' }, 'from')).toBe(
      'Pick a pickup date from today onwards.',
    );
  });

  it('accepts 30 days and rejects 31', () => {
    expectValid(quoteRequestSchema, { ...trip, from: '2026-12-11', to: '2027-01-09' });
    expectInvalidAt(quoteRequestSchema, { ...trip, from: '2026-12-11', to: '2027-01-10' }, 'to');
  });

  it('rejects a return before pickup', () => {
    expect(expectInvalidAt(quoteRequestSchema, { ...trip, to: '2026-12-10' }, 'to')).toBe(
      'The return date must be on or after the pickup date.',
    );
  });

  it('rejects impossible dates and bad ids', () => {
    expectInvalidAt(quoteRequestSchema, { ...trip, to: '2026-02-30' }, 'to');
    expectInvalidAt(quoteRequestSchema, { ...trip, vehicleId: 'abc' }, 'vehicleId');
  });

  it('reports an impossible date after the pickup instead of throwing', () => {
    // Regression: the range rule used to call daysInclusive() on '2027-02-30'.
    expect(() => quoteRequestSchema.safeParse({ ...trip, to: '2027-02-30' })).not.toThrow();
    expectInvalidAt(quoteRequestSchema, { ...trip, to: '2027-02-30' }, 'to');
  });

  it('switches "today" at Karachi midnight, not the machine clock', () => {
    vi.setSystemTime(new Date('2026-12-10T18:59:59Z')); // 23:59:59 on the 10th in Karachi
    expectValid(quoteRequestSchema, { ...trip, from: TODAY, to: TODAY });
    vi.setSystemTime(new Date('2026-12-10T19:00:00Z')); // 00:00 on the 11th; New York still on the 10th
    expectInvalidAt(quoteRequestSchema, { ...trip, from: TODAY, to: TODAY }, 'from');
  });
});

const card = {
  number: '4242 4242 4242 4242',
  expiry: '12/26',
  cvc: '123',
  nameOnCard: 'Ayesha Malik',
};

describe('cardSchema (simulated)', () => {
  useFixedNow();

  it('accepts a well-formed test card, ignoring spaces and dashes', () => {
    expect(expectValid(cardSchema, card).number).toBe('4242424242424242');
    expectValid(cardSchema, { ...card, number: '4242-4242-4242-4242' });
  });

  it.each([
    ['4242424242424241', 'fails Luhn'],
    ['424242424242', '12 digits'],
    ['42424242424242424242', '20 digits'],
    ['4242 4242 abcd 4242', 'letters'],
  ])('rejects %s (%s)', (number) => {
    expectInvalidAt(cardSchema, { ...card, number }, 'number');
  });

  it('asks for an empty or blank card number first', () => {
    for (const number of ['', '   ']) {
      expect(expectInvalidAt(cardSchema, { ...card, number }, 'number')).toBe(
        'Enter the card number.',
      );
    }
  });

  it('is valid through the end of the expiry month', () => {
    expectValid(cardSchema, { ...card, expiry: '12/26' });
    expect(expectInvalidAt(cardSchema, { ...card, expiry: '11/26' }, 'expiry')).toBe(
      'This card has expired.',
    );
    expectInvalidAt(cardSchema, { ...card, expiry: '13/27' }, 'expiry');
    // Regression: a malformed expiry used to crash the expiry check instead of failing.
    expect(expectInvalidAt(cardSchema, { ...card, expiry: '1/27' }, 'expiry')).toBe(
      'Enter the expiry as MM/YY.',
    );
  });

  it.each([
    ['123', true],
    ['1234', true],
    ['12', false],
    ['12a', false],
  ])('cvc %s → valid: %s', (cvc, valid) => {
    expect(cardSchema.safeParse({ ...card, cvc }).success).toBe(valid);
  });

  it('checks Luhn independently', () => {
    expect(passesLuhn('79927398713')).toBe(true);
    expect(passesLuhn('79927398710')).toBe(false);
  });
});

describe('bookingCreateSchema', () => {
  useFixedNow();

  it('keeps only the last 4 card digits', () => {
    const output = expectValid(bookingCreateSchema, { ...trip, paymentMethod: 'card', card });
    expect(output.cardLast4).toBe('4242');
    expect(output).not.toHaveProperty('card');
    expect(JSON.stringify(output)).not.toContain('4242424242424242');
  });

  it('needs card details for card payment', () => {
    expect(expectInvalidAt(bookingCreateSchema, { ...trip, paymentMethod: 'card' }, 'card')).toBe(
      'Enter your card details.',
    );
  });

  it('accepts cash at pickup without a card', () => {
    expect(
      expectValid(bookingCreateSchema, { ...trip, paymentMethod: 'cash' }).cardLast4,
    ).toBeNull();
  });

  it('applies the trip rules', () => {
    expectInvalidAt(
      bookingCreateSchema,
      { ...trip, from: '2026-12-01', paymentMethod: 'cash' },
      'from',
    );
    expectInvalidAt(bookingCreateSchema, { ...trip, paymentMethod: 'cheque' }, 'paymentMethod');
  });

  it('requires a UUID idempotency key', () => {
    expect(idempotencyKeySchema.safeParse(randomUUID()).success).toBe(true);
    expect(idempotencyKeySchema.safeParse('retry-1').success).toBe(false);
  });
});

describe('bookingStatusChangeSchema', () => {
  it.each(['confirmed', 'declined', 'cancelled', 'active', 'completed'])(
    'accepts to = %s',
    (to) => {
      expectValid(bookingStatusChangeSchema, { to });
    },
  );

  it.each(['pending', 'expired', 'lost'])('rejects to = %s (not settable)', (to) => {
    expectInvalidAt(bookingStatusChangeSchema, { to }, 'to');
  });

  it.each([
    [LIMITS.REASON.min, true],
    [LIMITS.REASON.max, true],
    [LIMITS.REASON.min - 1, false],
    [LIMITS.REASON.max + 1, false],
  ])('reason of %i characters → valid: %s', (length, valid) => {
    expect(
      bookingStatusChangeSchema.safeParse({ to: 'declined', reason: 'a'.repeat(length) }).success,
    ).toBe(valid);
  });

  describe('odometer', () =>
    itChecksIntBoundaries(
      bookingStatusChangeSchema,
      { to: 'active' },
      'odometer',
      LIMITS.ODOMETER,
    ));
});

describe('bookingListQuerySchema', () => {
  it('defaults to the upcoming tab, page 1 of 12', () => {
    expect(expectValid(bookingListQuerySchema, {})).toEqual({
      tab: 'upcoming',
      page: 1,
      pageSize: 12,
    });
  });

  it('rejects unknown tabs', () => {
    expectInvalidAt(bookingListQuerySchema, { tab: 'all' }, 'tab');
  });
});

describe('blackoutSchema', () => {
  useFixedNow();

  const block = { startDate: '2026-12-11', endDate: '2026-12-11' };

  it('accepts 1 to 90 days from today', () => {
    expectValid(blackoutSchema, { ...block, startDate: TODAY, endDate: TODAY });
    expectValid(blackoutSchema, { startDate: '2026-12-11', endDate: '2027-03-10' }); // 90 days
    expectInvalidAt(blackoutSchema, { startDate: '2026-12-11', endDate: '2027-03-11' }, 'endDate'); // 91
  });

  it('rejects past starts and reversed ranges', () => {
    expectInvalidAt(blackoutSchema, { ...block, startDate: '2026-12-09' }, 'startDate');
    expectInvalidAt(blackoutSchema, { startDate: '2026-12-12', endDate: '2026-12-11' }, 'endDate');
  });

  it('limits the reason', () => {
    expectValid(blackoutSchema, { ...block, reason: 'Service' });
    expectInvalidAt(
      blackoutSchema,
      { ...block, reason: 'a'.repeat(LIMITS.BLACKOUT_REASON_MAX + 1) },
      'reason',
    );
  });
});

const review = {
  rating: 5,
  cleanliness: 4,
  condition: 5,
  communication: 5,
  value: 4,
  comment: 'Clean car.',
};

describe('reviewCreateSchema', () => {
  it('accepts a full review and an empty comment', () => {
    expectValid(reviewCreateSchema, review);
    expect(expectValid(reviewCreateSchema, { ...review, comment: '' }).comment).toBeNull();
  });

  describe.each(['rating', 'cleanliness', 'condition', 'communication', 'value'])('%s', (field) => {
    itChecksIntBoundaries(reviewCreateSchema, review, field, LIMITS.RATING);
  });

  it('limits the comment to 500 characters', () => {
    expectValid(reviewCreateSchema, { ...review, comment: 'a'.repeat(500) });
    expectInvalidAt(reviewCreateSchema, { ...review, comment: 'a'.repeat(501) }, 'comment');
  });
});

describe('reviewReplySchema', () => {
  it.each([
    ['Thank you!', true],
    ['a'.repeat(500), true],
    ['a'.repeat(501), false],
    ['   ', false],
  ])('reply %#  → valid: %s', (reply, valid) => {
    expect(reviewReplySchema.safeParse({ reply }).success).toBe(valid);
  });
});
