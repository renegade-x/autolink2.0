import { describe, expect, it } from 'vitest';

import {
  canTransition,
  findTransition,
  isTerminalStatus,
  nextStatuses,
  paymentStatusAfter,
  tabForStatus,
} from '../src/bookingStatus.js';
import { BOOKING_STATUS_VALUES } from '../src/constants.js';

// Written out by hand from PRD 5.8 (+ system cancel, decision 2026-12-06) so the
// test does not trust the table it checks. Format: "from>to:actor", "new" = creation.
const ALLOWED = new Set([
  'new>pending:customer',
  'new>confirmed:customer',
  'pending>confirmed:dealer',
  'pending>declined:dealer',
  'pending>cancelled:customer',
  'pending>cancelled:system',
  'pending>expired:system',
  'confirmed>active:dealer',
  'confirmed>cancelled:customer',
  'confirmed>cancelled:dealer',
  'confirmed>cancelled:system',
  'active>completed:dealer',
]);

const FROM_VALUES = [null, ...BOOKING_STATUS_VALUES];
const ACTORS = ['customer', 'dealer', 'admin', 'system'];

const matrix = FROM_VALUES.flatMap((from) =>
  BOOKING_STATUS_VALUES.flatMap((to) =>
    ACTORS.map((actor) => [from, to, actor, ALLOWED.has(`${from ?? 'new'}>${to}:${actor}`)]),
  ),
);

describe('canTransition', () => {
  it('covers every from × to × actor combination', () => {
    expect(matrix).toHaveLength(8 * 7 * 4);
    expect(matrix.filter(([, , , allowed]) => allowed)).toHaveLength(ALLOWED.size);
  });

  it.each(matrix)('%s → %s by %s: %s', (from, to, actor, allowed) => {
    expect(canTransition(from, to, actor)).toBe(allowed);
  });

  it('never lets an admin act directly (admin removal acts as system)', () => {
    expect(matrix.some(([, , actor, allowed]) => actor === 'admin' && allowed)).toBe(false);
  });
});

describe('transition requirements', () => {
  it('requires a reason to decline and for a dealer to cancel', () => {
    expect(findTransition('pending', 'declined', 'dealer').requiresReason).toBe(true);
    expect(findTransition('confirmed', 'cancelled', 'dealer').requiresReason).toBe(true);
    expect(findTransition('confirmed', 'cancelled', 'customer').requiresReason).toBeFalsy();
    expect(findTransition('pending', 'cancelled', 'customer').requiresReason).toBeFalsy();
  });

  it('records the odometer at pickup and return', () => {
    expect(findTransition('confirmed', 'active', 'dealer').requiresOdometer).toBe(true);
    expect(findTransition('active', 'completed', 'dealer').requiresOdometer).toBe(true);
    expect(findTransition('pending', 'confirmed', 'dealer').requiresOdometer).toBeFalsy();
  });

  it('returns undefined for a forbidden move', () => {
    expect(findTransition('completed', 'active', 'dealer')).toBeUndefined();
  });
});

describe('nextStatuses', () => {
  it('lists what each actor can do next', () => {
    expect(nextStatuses('pending', 'dealer')).toEqual(['confirmed', 'declined']);
    expect(nextStatuses('pending', 'customer')).toEqual(['cancelled']);
    expect(nextStatuses('confirmed', 'dealer')).toEqual(['active', 'cancelled']);
    expect(nextStatuses('completed', 'dealer')).toEqual([]);
  });
});

describe('isTerminalStatus', () => {
  it.each([
    ['pending', false],
    ['confirmed', false],
    ['active', false],
    ['completed', true],
    ['declined', true],
    ['cancelled', true],
    ['expired', true],
  ])('%s → %s', (status, terminal) => {
    expect(isTerminalStatus(status)).toBe(terminal);
  });

  it('terminal statuses have no way out', () => {
    BOOKING_STATUS_VALUES.filter(isTerminalStatus).forEach((status) => {
      ACTORS.forEach((actor) => expect(nextStatuses(status, actor)).toEqual([]));
    });
  });
});

describe('tabForStatus', () => {
  it.each([
    ['pending', 'upcoming'],
    ['confirmed', 'upcoming'],
    ['active', 'active'],
    ['completed', 'past'],
    ['declined', 'cancelled'],
    ['cancelled', 'cancelled'],
    ['expired', 'cancelled'],
  ])('%s → %s', (status, tab) => {
    expect(tabForStatus(status)).toBe(tab);
  });

  it('rejects unknown statuses', () => {
    expect(() => tabForStatus('lost')).toThrow(RangeError);
  });
});

describe('paymentStatusAfter (PRD 5.9)', () => {
  const card = (status) => ({ method: 'card', status });
  const cash = (status) => ({ method: 'cash', status });

  it.each([
    ['confirmed', card('authorised'), 'paid'],
    ['confirmed', card('paid'), null],
    ['confirmed', cash('due_at_pickup'), null],
    ['active', cash('due_at_pickup'), 'paid'],
    ['active', card('paid'), null],
    ['completed', card('paid'), null],
    ['completed', cash('paid'), null],
    ['declined', card('authorised'), 'refunded'],
    ['expired', card('authorised'), 'refunded'],
    ['cancelled', card('authorised'), 'refunded'],
    ['cancelled', card('paid'), 'refunded'],
    ['cancelled', card('refunded'), null],
    ['declined', cash('due_at_pickup'), 'void'],
    ['expired', cash('due_at_pickup'), 'void'],
    ['cancelled', cash('due_at_pickup'), 'void'],
    ['cancelled', cash('paid'), null],
  ])('%s with %o → %s', (to, payment, expected) => {
    expect(paymentStatusAfter(to, payment)).toBe(expected);
  });
});
