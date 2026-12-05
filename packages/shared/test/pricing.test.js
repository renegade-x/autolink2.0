import { describe, expect, it } from 'vitest';

import { addDaysToDate } from '../src/dates.js';
import { discountPctForDays, extraKmCharge, isDriverChoiceAllowed, quote } from '../src/pricing.js';

const FROM = '2026-12-11';
/** @param {number} days */
const toFor = (days) => addDaysToDate(FROM, days - 1);

const vehicle = Object.freeze({
  pricePerDay: 9500,
  driverOption: 'both',
  driverFeePerDay: 3000,
  weeklyDiscountPct: 10,
  monthlyDiscountPct: 20,
  depositAmount: 50000,
  kmPerDay: 200,
  extraKmFee: 25,
});

describe('quote', () => {
  it('prices a 3-day self-drive trip', () => {
    expect(quote({ vehicle, from: FROM, to: '2026-12-13' })).toEqual({
      days: 3,
      withDriver: false,
      dailyRate: 9500,
      carSubtotal: 28500,
      discountPct: 0,
      discountAmount: 0,
      driverFeePerDay: 0,
      driverTotal: 0,
      total: 28500,
      depositAmount: 50000,
      kmPerDay: 200,
      kmIncluded: 600,
      extraKmFee: 25,
    });
  });

  it('adds the driver fee for every day and keeps the deposit out of the total', () => {
    const result = quote({ vehicle, from: FROM, to: '2026-12-13', withDriver: true });
    expect(result.driverFeePerDay).toBe(3000);
    expect(result.driverTotal).toBe(9000);
    expect(result.total).toBe(28500 + 9000);
    expect(result.depositAmount).toBe(50000);
  });

  it('counts a same-day trip as 1 day', () => {
    expect(quote({ vehicle, from: FROM, to: FROM }).days).toBe(1);
  });

  it.each([
    [6, 0],
    [7, 10],
    [27, 10],
    [28, 20],
    [30, 20],
  ])('%i days → %i%% discount on the car subtotal only', (days, pct) => {
    const result = quote({ vehicle, from: FROM, to: toFor(days), withDriver: true });
    const subtotal = 9500 * days;
    expect(result.discountPct).toBe(pct);
    expect(result.discountAmount).toBe(Math.round((subtotal * pct) / 100));
    expect(result.total).toBe(subtotal - result.discountAmount + 3000 * days);
  });

  it('rounds the discount to whole rupees', () => {
    // 1001 × 7 = 7007; 15% = 1051.05 → 1051
    const odd = { ...vehicle, pricePerDay: 1001, weeklyDiscountPct: 15 };
    expect(quote({ vehicle: odd, from: FROM, to: toFor(7) }).discountAmount).toBe(1051);
    // 1150 × 7 = 8050; 1% = 80.5 → 81 (half rounds up)
    const half = { ...vehicle, pricePerDay: 1150, weeklyDiscountPct: 1 };
    const result = quote({ vehicle: half, from: FROM, to: toFor(7) });
    expect(result.discountAmount).toBe(81);
    expect(Number.isInteger(result.total)).toBe(true);
  });

  it.each([0, 31])('rejects a %i-day trip', (days) => {
    const to = days === 0 ? addDaysToDate(FROM, -1) : toFor(days);
    expect(() => quote({ vehicle, from: FROM, to })).toThrow(RangeError);
  });

  it('rejects a rental kind the car does not offer', () => {
    expect(() =>
      quote({
        vehicle: { ...vehicle, driverOption: 'self' },
        from: FROM,
        to: FROM,
        withDriver: true,
      }),
    ).toThrow(/with a driver/);
    expect(() =>
      quote({ vehicle: { ...vehicle, driverOption: 'driver' }, from: FROM, to: FROM }),
    ).toThrow(/self-drive/);
  });
});

describe('isDriverChoiceAllowed', () => {
  it.each([
    ['self', false, true],
    ['self', true, false],
    ['driver', true, true],
    ['driver', false, false],
    ['both', true, true],
    ['both', false, true],
  ])('%s car, withDriver %s → %s', (option, withDriver, allowed) => {
    expect(isDriverChoiceAllowed(option, withDriver)).toBe(allowed);
  });
});

describe('discountPctForDays', () => {
  it('uses the monthly rate from 28 days even if lower than weekly', () => {
    expect(discountPctForDays(28, { weeklyDiscountPct: 15, monthlyDiscountPct: 5 })).toBe(5);
  });
});

describe('extraKmCharge', () => {
  const terms = { kmPerDay: 200, days: 3, extraKmFee: 25 };

  it('is zero within the included kilometres', () => {
    expect(extraKmCharge({ ...terms, startOdometer: 10000, endOdometer: 10600 })).toBe(0);
    expect(extraKmCharge({ ...terms, startOdometer: 10000, endOdometer: 10000 })).toBe(0);
  });

  it('charges each kilometre over the allowance', () => {
    // 650 driven, 600 included → 50 × Rs 25
    expect(extraKmCharge({ ...terms, startOdometer: 10000, endOdometer: 10650 })).toBe(1250);
  });

  it('rejects an end reading below the start', () => {
    expect(() => extraKmCharge({ ...terms, startOdometer: 10000, endOdometer: 9999 })).toThrow(
      RangeError,
    );
  });
});
