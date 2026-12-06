import { describe, expect, it } from 'vitest';

import { VEHICLE_STATUS_VALUES } from '../src/constants.js';
import {
  dealershipDefaultsSchema,
  fleetQuerySchema,
  VEHICLE_TERM_KEYS,
} from '../src/schemas/index.js';
import {
  canDealerChangeVehicleStatus,
  isVehicleEditable,
  statusNeedsNoOpenBookings,
  statusNeedsPublishChecks,
} from '../src/vehicleStatus.js';
import { expectInvalidAt, expectValid } from './helpers.js';

describe('canDealerChangeVehicleStatus (every pair)', () => {
  const allowed = new Set([
    'active>paused',
    'active>archived',
    'paused>active',
    'paused>archived',
    'archived>active',
    'archived>paused',
  ]);
  const pairs = VEHICLE_STATUS_VALUES.flatMap((from) =>
    VEHICLE_STATUS_VALUES.map((to) => [from, to]),
  );

  it.each(pairs)('%s → %s', (from, to) => {
    expect(canDealerChangeVehicleStatus(from, to)).toBe(allowed.has(`${from}>${to}`));
  });

  it('rejects unknown statuses', () => {
    expect(canDealerChangeVehicleStatus('sold', 'active')).toBe(false);
  });
});

describe('status side rules', () => {
  it('only going active needs the publish checks', () => {
    expect(VEHICLE_STATUS_VALUES.filter(statusNeedsPublishChecks)).toEqual(['active']);
  });

  it('only archiving needs no open bookings', () => {
    expect(VEHICLE_STATUS_VALUES.filter(statusNeedsNoOpenBookings)).toEqual(['archived']);
  });

  it('archived and removed cars are read-only', () => {
    expect(VEHICLE_STATUS_VALUES.filter((s) => !isVehicleEditable(s))).toEqual([
      'archived',
      'removed',
    ]);
  });
});

describe('dealershipDefaultsSchema', () => {
  it('accepts empty terms and no rules', () => {
    expect(expectValid(dealershipDefaultsSchema, { terms: {}, rules: [] })).toEqual({
      terms: {},
      rules: [],
    });
  });

  it('accepts null to clear a term', () => {
    const terms = Object.fromEntries(VEHICLE_TERM_KEYS.map((key) => [key, null]));
    expectValid(dealershipDefaultsSchema, { terms, rules: [] });
  });

  it('uses the car limits', () => {
    expectInvalidAt(
      dealershipDefaultsSchema,
      { terms: { kmPerDay: 49 }, rules: [] },
      'terms.kmPerDay',
    );
    expectInvalidAt(
      dealershipDefaultsSchema,
      { terms: { weeklyDiscountPct: 51 }, rules: [] },
      'terms.weeklyDiscountPct',
    );
    expectValid(dealershipDefaultsSchema, { terms: { kmPerDay: 50, depositAmount: 0 }, rules: [] });
  });

  it('needs a driver fee when the default offers a driver', () => {
    const message = expectInvalidAt(
      dealershipDefaultsSchema,
      { terms: { driverOption: 'both' }, rules: [] },
      'terms.driverFeePerDay',
    );
    expect(message).toMatch(/driver fee/i);
    expectValid(dealershipDefaultsSchema, {
      terms: { driverOption: 'both', driverFeePerDay: 3000 },
      rules: [],
    });
  });

  it('checks rules like a car does', () => {
    expectInvalidAt(
      dealershipDefaultsSchema,
      { terms: {}, rules: [{ ruleKey: 'no_pets' }, { ruleKey: 'no_pets' }] },
      'rules.1.ruleKey',
    );
  });

  it('does not take a price per day', () => {
    expect(VEHICLE_TERM_KEYS).not.toContain('pricePerDay');
    const parsed = expectValid(dealershipDefaultsSchema, {
      terms: { pricePerDay: 5000 },
      rules: [],
    });
    expect(parsed.terms).toEqual({});
  });
});

describe('fleetQuerySchema', () => {
  it('defaults paging and allows a status', () => {
    expect(expectValid(fleetQuerySchema, {})).toEqual({ page: 1, pageSize: 12 });
    expect(expectValid(fleetQuerySchema, { status: 'paused', page: '2' })).toEqual({
      status: 'paused',
      page: 2,
      pageSize: 12,
    });
    expectValid(fleetQuerySchema, { status: '' });
    expectInvalidAt(fleetQuerySchema, { status: 'sold' }, 'status');
  });
});
