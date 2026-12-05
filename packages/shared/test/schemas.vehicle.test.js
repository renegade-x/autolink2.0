import { randomUUID } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { LIMITS } from '../src/constants.js';
import {
  imageOrderSchema,
  vehicleBasicsSchema,
  vehicleDraftCreateSchema,
  vehicleFeaturesSchema,
  vehiclePricingSchema,
  vehiclePublishSchema,
  vehicleRulesSchema,
  vehicleStatusSchema,
  vehicleUpdateSchema,
} from '../src/schemas/index.js';
import {
  expectInvalidAt,
  expectValid,
  itChecksIntBoundaries,
  itChecksTextLength,
  useFixedNow,
} from './helpers.js';

const basics = {
  make: 'Toyota',
  model: 'Corolla',
  variant: 'Altis 1.6',
  year: 2022,
  category: 'sedan',
  transmission: 'automatic',
  fuel: 'petrol',
  seats: 5,
  bags: 3,
  description: 'Well kept, serviced every 5,000 km.',
  city: 'Lahore',
  pickupArea: 'Gulberg',
};

const pricing = {
  pricePerDay: 9000,
  driverOption: 'both',
  driverFeePerDay: 3000,
  weeklyDiscountPct: 10,
  monthlyDiscountPct: 20,
  depositAmount: 50000,
  kmPerDay: 200,
  extraKmFee: 25,
  instantBook: false,
};

describe('vehicleBasicsSchema', () => {
  useFixedNow();

  it('accepts a complete step', () => {
    expectValid(vehicleBasicsSchema, basics);
  });

  describe('make', () => itChecksTextLength(vehicleBasicsSchema, basics, 'make', LIMITS.MAKE));
  describe('model', () => itChecksTextLength(vehicleBasicsSchema, basics, 'model', LIMITS.MODEL));
  describe('pickup area', () =>
    itChecksTextLength(vehicleBasicsSchema, basics, 'pickupArea', LIMITS.AREA));
  describe('seats', () =>
    itChecksIntBoundaries(vehicleBasicsSchema, basics, 'seats', LIMITS.SEATS));
  describe('bags', () => itChecksIntBoundaries(vehicleBasicsSchema, basics, 'bags', LIMITS.BAGS));

  describe('year: 1990 to current Karachi year + 1 (2026 + 1)', () => {
    it.each([
      [1990, true],
      [2027, true],
      [1989, false],
      [2028, false],
      [2022.5, false],
    ])('%s → valid: %s', (year, valid) => {
      expect(vehicleBasicsSchema.safeParse({ ...basics, year }).success).toBe(valid);
    });

    it('names the latest allowed year', () => {
      expect(expectInvalidAt(vehicleBasicsSchema, { ...basics, year: 2028 }, 'year')).toBe(
        'Year must be 2027 or earlier.',
      );
    });
  });

  it('limits the description to 1,000 characters and clears it when empty', () => {
    expectValid(vehicleBasicsSchema, { ...basics, description: 'a'.repeat(1000) });
    expectInvalidAt(
      vehicleBasicsSchema,
      { ...basics, description: 'a'.repeat(1001) },
      'description',
    );
    expect(
      expectValid(vehicleBasicsSchema, { ...basics, description: '  ' }).description,
    ).toBeNull();
  });

  it.each(['category', 'transmission', 'fuel', 'city'])('rejects an unknown %s', (field) => {
    expectInvalidAt(vehicleBasicsSchema, { ...basics, [field]: 'other' }, field);
  });
});

describe('vehiclePricingSchema', () => {
  it('accepts a complete step', () => {
    expectValid(vehiclePricingSchema, pricing);
  });

  describe('price per day (Rs 1,000 to Rs 500,000)', () => {
    itChecksIntBoundaries(vehiclePricingSchema, pricing, 'pricePerDay', LIMITS.PRICE_PER_DAY);

    it('shows limits as money', () => {
      expect(
        expectInvalidAt(vehiclePricingSchema, { ...pricing, pricePerDay: 999 }, 'pricePerDay'),
      ).toBe('Price per day must be at least Rs 1,000.');
    });
  });

  describe('driver fee', () => {
    itChecksIntBoundaries(
      vehiclePricingSchema,
      pricing,
      'driverFeePerDay',
      LIMITS.DRIVER_FEE_PER_DAY,
    );

    it.each(['driver', 'both'])('is required when the option is %s', (driverOption) => {
      expectInvalidAt(
        vehiclePricingSchema,
        { ...pricing, driverOption, driverFeePerDay: null },
        'driverFeePerDay',
      );
      const { driverFeePerDay: _fee, ...withoutFee } = pricing;
      expectInvalidAt(vehiclePricingSchema, { ...withoutFee, driverOption }, 'driverFeePerDay');
    });

    it('is optional for self-drive only cars', () => {
      expectValid(vehiclePricingSchema, {
        ...pricing,
        driverOption: 'self',
        driverFeePerDay: null,
      });
    });
  });

  describe('weekly discount', () =>
    itChecksIntBoundaries(vehiclePricingSchema, pricing, 'weeklyDiscountPct', LIMITS.DISCOUNT_PCT));
  describe('monthly discount', () =>
    itChecksIntBoundaries(
      vehiclePricingSchema,
      pricing,
      'monthlyDiscountPct',
      LIMITS.DISCOUNT_PCT,
    ));
  describe('deposit', () =>
    itChecksIntBoundaries(vehiclePricingSchema, pricing, 'depositAmount', LIMITS.DEPOSIT));
  describe('km per day', () =>
    itChecksIntBoundaries(vehiclePricingSchema, pricing, 'kmPerDay', LIMITS.KM_PER_DAY));
  describe('extra-km fee', () =>
    itChecksIntBoundaries(vehiclePricingSchema, pricing, 'extraKmFee', LIMITS.EXTRA_KM_FEE));

  it('requires instant book to be a boolean', () => {
    expectInvalidAt(vehiclePricingSchema, { ...pricing, instantBook: 'yes' }, 'instantBook');
  });
});

describe('vehiclePublishSchema, vehicleUpdateSchema, vehicleDraftCreateSchema', () => {
  useFixedNow();

  it('publish needs every basics and pricing field', () => {
    expectValid(vehiclePublishSchema, { ...basics, ...pricing });
    expectInvalidAt(vehiclePublishSchema, { ...basics }, 'pricePerDay');
    expectInvalidAt(
      vehiclePublishSchema,
      { ...basics, ...pricing, driverFeePerDay: null },
      'driverFeePerDay',
    );
  });

  it('update accepts any subset but not an empty body', () => {
    expectValid(vehicleUpdateSchema, { pricePerDay: 5000 });
    expectInvalidAt(vehicleUpdateSchema, { pricePerDay: 500 }, 'pricePerDay');
    expect(vehicleUpdateSchema.safeParse({}).success).toBe(false);
  });

  it('a new draft may start empty', () => {
    expectValid(vehicleDraftCreateSchema, {});
  });
});

describe('vehicleFeaturesSchema and vehicleRulesSchema', () => {
  it('accepts unique feature ids up to the limit', () => {
    const ids = Array.from({ length: LIMITS.FEATURES_MAX }, () => randomUUID());
    expectValid(vehicleFeaturesSchema, { featureIds: ids });
    expectInvalidAt(vehicleFeaturesSchema, { featureIds: [...ids, randomUUID()] }, 'featureIds');
  });

  it('rejects duplicate and malformed feature ids', () => {
    const id = randomUUID();
    expectInvalidAt(vehicleFeaturesSchema, { featureIds: [id, id] }, 'featureIds');
    expectInvalidAt(vehicleFeaturesSchema, { featureIds: ['abc'] }, 'featureIds.0');
  });

  it('accepts standard rules once each and several custom rules', () => {
    expectValid(vehicleRulesSchema, {
      rules: [
        { ruleKey: 'no_smoking', fineAmount: 5000 },
        { ruleKey: 'same_fuel' },
        { ruleKey: 'custom', customText: 'No off-road driving' },
        { ruleKey: 'custom', customText: 'Return the car washed' },
      ],
    });
  });

  it('rejects a repeated standard rule', () => {
    expectInvalidAt(
      vehicleRulesSchema,
      { rules: [{ ruleKey: 'no_pets' }, { ruleKey: 'no_pets' }] },
      'rules.1.ruleKey',
    );
  });

  it('needs text for a custom rule', () => {
    expectInvalidAt(vehicleRulesSchema, { rules: [{ ruleKey: 'custom' }] }, 'rules.0.customText');
    expectInvalidAt(
      vehicleRulesSchema,
      { rules: [{ ruleKey: 'custom', customText: 'ab' }] },
      'rules.0.customText',
    );
  });

  it('limits fines and the number of rules', () => {
    expectInvalidAt(
      vehicleRulesSchema,
      { rules: [{ ruleKey: 'no_smoking', fineAmount: LIMITS.RULE_FINE.max + 1 }] },
      'rules.0.fineAmount',
    );
    const many = Array.from({ length: LIMITS.RULES_MAX + 1 }, (_, i) => ({
      ruleKey: 'custom',
      customText: `House rule ${i + 1}`,
    }));
    expectInvalidAt(vehicleRulesSchema, { rules: many }, 'rules');
  });
});

describe('vehicleStatusSchema and imageOrderSchema', () => {
  it.each(['active', 'paused', 'archived'])('dealer can set %s', (status) => {
    expectValid(vehicleStatusSchema, { status });
  });

  it.each(['draft', 'removed'])('dealer cannot set %s directly', (status) => {
    expectInvalidAt(vehicleStatusSchema, { status }, 'status');
  });

  it('orders up to 10 unique photos', () => {
    const ids = Array.from({ length: LIMITS.PHOTOS.max }, () => randomUUID());
    expectValid(imageOrderSchema, { imageIds: ids });
    expectInvalidAt(imageOrderSchema, { imageIds: [...ids, randomUUID()] }, 'imageIds');
    expectInvalidAt(imageOrderSchema, { imageIds: [ids[0], ids[0]] }, 'imageIds');
    expectInvalidAt(imageOrderSchema, { imageIds: [] }, 'imageIds');
  });
});
