import { describe, expect, it } from 'vitest';

import {
  datesBetween,
  monthRange,
  monthsBetween,
  percentChange,
  sharedDays,
  utilisationPct,
} from '../src/index.js';

describe('monthRange', () => {
  it('gives the first and last day of the month', () => {
    expect(monthRange('2026-12-10')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(monthRange('2028-02-15')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });

  it('shifts across years', () => {
    expect(monthRange('2026-01-31', -1)).toEqual({ from: '2025-12-01', to: '2025-12-31' });
    expect(monthRange('2026-12-31', 1)).toEqual({ from: '2027-01-01', to: '2027-01-31' });
  });

  it('rejects a bad date', () => {
    expect(() => monthRange('2026-02-30')).toThrow(RangeError);
  });
});

describe('monthsBetween', () => {
  it('lists every month the range touches', () => {
    expect(monthsBetween('2026-11-30', '2027-02-01')).toEqual([
      '2026-11',
      '2026-12',
      '2027-01',
      '2027-02',
    ]);
    expect(monthsBetween('2026-12-05', '2026-12-06')).toEqual(['2026-12']);
  });
});

describe('sharedDays', () => {
  const month = { from: '2026-12-01', to: '2026-12-31' };

  it('counts inclusive days inside the window', () => {
    expect(sharedDays({ from: '2026-12-10', to: '2026-12-12' }, month)).toBe(3);
    expect(sharedDays({ from: '2026-11-29', to: '2026-12-02' }, month)).toBe(2);
    expect(sharedDays({ from: '2026-12-31', to: '2027-01-03' }, month)).toBe(1);
  });

  it('is 0 when the ranges do not touch', () => {
    expect(sharedDays({ from: '2026-11-20', to: '2026-11-30' }, month)).toBe(0);
  });
});

describe('datesBetween', () => {
  it('lists each day, ends included', () => {
    expect(datesBetween('2026-12-30', '2027-01-02')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
  });
});

describe('utilisationPct', () => {
  it('rounds booked / available to a whole percent', () => {
    expect(utilisationPct(31, 62)).toBe(50);
    expect(utilisationPct(1, 3)).toBe(33);
    expect(utilisationPct(2, 3)).toBe(67);
  });

  it('is null without available days and never above 100', () => {
    expect(utilisationPct(0, 0)).toBeNull();
    expect(utilisationPct(5, 4)).toBe(100);
  });
});

describe('percentChange', () => {
  it('compares with the previous value', () => {
    expect(percentChange(150, 100)).toBe(50);
    expect(percentChange(50, 100)).toBe(-50);
    expect(percentChange(100, 100)).toBe(0);
  });

  it('is null when the previous value is 0', () => {
    expect(percentChange(100, 0)).toBeNull();
  });
});
