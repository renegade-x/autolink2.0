import { describe, expect, it } from 'vitest';

import {
  addDaysToDate,
  cancellationDeadline,
  currentYearInKarachi,
  daysInclusive,
  isCancellationOpen,
  isPickupDayReached,
  isRequestOpen,
  isIsoDate,
  rangesOverlapInclusive,
  requestExpiresAt,
  startOfBusinessDay,
  todayInKarachi,
} from '../src/dates.js';

describe('todayInKarachi', () => {
  it('runs on a machine in another zone (test env TZ)', () => {
    expect(process.env.TZ).toBe('America/New_York');
  });

  it('is still the 10th one millisecond before Karachi midnight', () => {
    expect(todayInKarachi(new Date('2026-12-10T18:59:59.999Z'))).toBe('2026-12-10');
  });

  it('becomes the 11th at Karachi midnight (19:00 UTC), while New York is still on the 10th', () => {
    expect(todayInKarachi(new Date('2026-12-10T19:00:00.000Z'))).toBe('2026-12-11');
  });

  it('rolls the year at Karachi midnight on 31 Dec', () => {
    expect(todayInKarachi(new Date('2026-12-31T19:00:00Z'))).toBe('2027-01-01');
    expect(currentYearInKarachi(new Date('2026-12-31T18:59:59Z'))).toBe(2026);
    expect(currentYearInKarachi(new Date('2026-12-31T19:00:00Z'))).toBe(2027);
  });
});

describe('daysInclusive', () => {
  it.each([
    ['2026-12-10', '2026-12-10', 1],
    ['2026-12-10', '2026-12-12', 3],
    ['2026-12-28', '2027-01-03', 7],
    ['2028-02-28', '2028-03-01', 3],
    ['2027-02-28', '2027-03-01', 2],
    // US DST change in the machine zone must not shift the count.
    ['2027-03-13', '2027-03-15', 3],
    ['2026-11-01', '2026-11-30', 30],
  ])('%s to %s is %i days', (from, to, days) => {
    expect(daysInclusive(from, to)).toBe(days);
  });

  it('rejects malformed dates', () => {
    expect(() => daysInclusive('2026-2-1', '2026-02-03')).toThrow(RangeError);
    expect(() => daysInclusive('2026-02-30', '2026-03-01')).toThrow(RangeError);
  });
});

describe('isIsoDate', () => {
  it.each(['2026-12-10', '2028-02-29'])('accepts %s', (value) => {
    expect(isIsoDate(value)).toBe(true);
  });

  it.each([
    '2026-02-29',
    '2026-13-01',
    '2026-12-32',
    '10-12-2026',
    '2026-12-10T00:00:00Z',
    '',
    null,
    20261210,
  ])('rejects %s', (value) => {
    expect(isIsoDate(value)).toBe(false);
  });
});

describe('addDaysToDate', () => {
  it('crosses month and year boundaries', () => {
    expect(addDaysToDate('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysToDate('2026-03-01', -1)).toBe('2026-02-28');
  });
});

describe('rangesOverlapInclusive', () => {
  const booked = { from: '2026-12-08', to: '2026-12-10' };

  it.each([
    [{ from: '2026-12-10', to: '2026-12-12' }, true, 'same-day handover counts as overlap'],
    [{ from: '2026-12-11', to: '2026-12-12' }, false, 'next day is free'],
    [{ from: '2026-12-05', to: '2026-12-07' }, false, 'ends the day before'],
    [{ from: '2026-12-05', to: '2026-12-08' }, true, 'ends on the first booked day'],
    [{ from: '2026-12-09', to: '2026-12-09' }, true, 'inside'],
    [{ from: '2026-12-01', to: '2026-12-31' }, true, 'covers it'],
  ])('%o → %s (%s)', (range, expected) => {
    expect(rangesOverlapInclusive(booked, range)).toBe(expected);
    expect(rangesOverlapInclusive(range, booked)).toBe(expected);
  });
});

describe('cancellation window', () => {
  it('pickup day starts at 00:00 Karachi', () => {
    expect(startOfBusinessDay('2026-12-12').toISOString()).toBe('2026-12-11T19:00:00.000Z');
  });

  it('closes 24 hours before the pickup day starts', () => {
    expect(cancellationDeadline('2026-12-12').toISOString()).toBe('2026-12-10T19:00:00.000Z');
  });

  it('is open one millisecond before the deadline and closed at it', () => {
    expect(isCancellationOpen('2026-12-12', new Date('2026-12-10T18:59:59.999Z'))).toBe(true);
    expect(isCancellationOpen('2026-12-12', new Date('2026-12-10T19:00:00.000Z'))).toBe(false);
  });

  it('rejects malformed dates', () => {
    expect(() => startOfBusinessDay('12/12/2026')).toThrow(RangeError);
  });
});

describe('request expiry', () => {
  const createdAt = '2026-12-10T08:30:00.000Z';

  it('expires 24 hours after the request', () => {
    expect(requestExpiresAt(createdAt).toISOString()).toBe('2026-12-11T08:30:00.000Z');
  });

  it('is open until the last millisecond before expiry', () => {
    expect(isRequestOpen(createdAt, new Date('2026-12-11T08:29:59.999Z'))).toBe(true);
    expect(isRequestOpen(createdAt, new Date('2026-12-11T08:30:00.000Z'))).toBe(false);
  });
});

describe('isPickupDayReached', () => {
  it('turns true at Karachi midnight on the pickup date, not New York midnight', () => {
    expect(isPickupDayReached('2026-12-11', new Date('2026-12-10T18:59:59.999Z'))).toBe(false);
    expect(isPickupDayReached('2026-12-11', new Date('2026-12-10T19:00:00.000Z'))).toBe(true);
  });

  it('stays true after the pickup date', () => {
    expect(isPickupDayReached('2026-12-11', new Date('2026-12-20T12:00:00.000Z'))).toBe(true);
  });
});
