import { describe, expect, it } from 'vitest';

import {
  formatCalendarDay,
  formatDate,
  formatDateTime,
  formatDays,
  formatMonth,
  formatPKR,
  formatRange,
  formatTimeLeft,
  vehicleTitle,
} from '../src/format.js';

describe('formatPKR', () => {
  it.each([
    [13300, 'Rs 13,300'],
    [0, 'Rs 0'],
    [999, 'Rs 999'],
    [1330000, 'Rs 1,330,000'],
    [-500, '-Rs 500'],
  ])('%i → %s', (amount, expected) => {
    expect(formatPKR(amount)).toBe(expected);
  });

  it.each([12.5, Number.NaN, Infinity, '1000', null])(
    'rejects %s (money is whole PKR)',
    (value) => {
      expect(() => formatPKR(value)).toThrow(TypeError);
    },
  );
});

describe('formatDate', () => {
  it('shows a business date as that calendar day', () => {
    expect(formatDate('2026-12-11')).toBe('Fri, 11 Dec');
    expect(formatDate('2026-12-11', 'long')).toBe('11 December 2026');
  });

  it('shows an instant in Karachi time, not the machine zone', () => {
    // 00:30 on the 11th in Karachi; still the 10th in New York and UTC.
    expect(formatDate('2026-12-10T19:30:00Z')).toBe('Fri, 11 Dec');
    expect(formatDate(new Date('2026-12-10T19:30:00Z'), 'long')).toBe('11 December 2026');
    expect(formatDateTime('2026-12-10T19:30:00Z')).toBe('Fri, 11 Dec, 00:30');
  });

  it('rejects unknown styles and invalid values', () => {
    expect(() => formatDate('2026-12-11', 'short')).toThrow(RangeError);
    expect(() => formatDate('not a date')).toThrow(RangeError);
  });
});

describe('formatRange', () => {
  it.each([
    ['2026-12-11', '2026-12-13', '11 to 13 Dec'],
    ['2026-12-11', '2026-12-11', '11 Dec'],
    ['2026-11-28', '2026-12-02', '28 Nov to 2 Dec'],
    ['2026-12-28', '2027-01-02', '28 Dec 2026 to 2 Jan 2027'],
  ])('%s to %s → %s', (from, to, expected) => {
    expect(formatRange(from, to)).toBe(expected);
  });
});

describe('formatTimeLeft', () => {
  const now = new Date('2026-12-10T08:00:00.000Z');
  const at = (ms) => new Date(now.getTime() + ms);
  it.each([
    [5 * 3600_000 + 12 * 60_000 + 59_000, '5 h 12 min'],
    [3 * 3600_000, '3 h'],
    [12 * 60_000 + 30_000, '12 min'],
    [59_999, 'under 1 min'],
    [0, '0 min'],
    [-60_000, '0 min'],
  ])('%i ms → %s', (ms, text) => {
    expect(formatTimeLeft(at(ms), now)).toBe(text);
  });
});

describe('formatDays', () => {
  it('uses days, never nights', () => {
    expect(formatDays(1)).toBe('1 day');
    expect(formatDays(3)).toBe('3 days');
  });
});

describe('vehicleTitle', () => {
  it('joins what is filled in', () => {
    expect(vehicleTitle({ year: 2022, make: 'Toyota', model: 'Corolla', variant: 'Altis' })).toBe(
      '2022 Toyota Corolla Altis',
    );
    expect(vehicleTitle({ year: null, make: 'Suzuki', model: 'Alto', variant: null })).toBe(
      'Suzuki Alto',
    );
  });

  it('falls back for an empty draft', () => {
    expect(vehicleTitle({})).toBe('Untitled car');
    expect(vehicleTitle({ make: '' }, 'New car')).toBe('New car');
  });
});

describe('formatMonth', () => {
  it('writes a month short or long', () => {
    expect(formatMonth('2026-12')).toBe('Dec');
    expect(formatMonth('2027-01', 'long')).toBe('January 2027');
  });

  it('rejects bad months and styles', () => {
    expect(() => formatMonth('2026-13')).toThrow(RangeError);
    expect(() => formatMonth('2026-12', 'tiny')).toThrow(RangeError);
  });
});

describe('formatCalendarDay', () => {
  it('splits a business date into weekday and day', () => {
    expect(formatCalendarDay('2026-12-15')).toEqual({ weekday: 'Tue', day: '15' });
  });
});
