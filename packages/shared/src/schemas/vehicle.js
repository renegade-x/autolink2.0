/**
 * Vehicle schemas, one per step of the five-step form (PRD 5.3), plus the full
 * publish schema and the partial update the form saves between steps.
 */
import { z } from 'zod';

import {
  DEALER_VEHICLE_STATUSES,
  DRIVER_OPTIONS,
  DRIVER_OPTION_VALUES,
  FUEL_TYPES,
  LIMITS,
  RULE_KEYS,
  RULE_KEY_VALUES,
  TRANSMISSIONS,
  VEHICLE_CATEGORIES,
} from '../constants.js';
import { currentYearInKarachi } from '../dates.js';
import { intInRange, optionalText, requiredText, uuidSchema } from './common.js';
import { areaSchema, citySchema } from './dealership.js';

const yearSchema = intInRange('Year', {
  min: LIMITS.VEHICLE_YEAR_MIN,
  max: Number.MAX_SAFE_INTEGER,
}).refine((year) => year <= currentYearInKarachi() + LIMITS.VEHICLE_YEAR_AHEAD, {
  error: () => `Year must be ${currentYearInKarachi() + LIMITS.VEHICLE_YEAR_AHEAD} or earlier.`,
});

/** Step 1: Basics. */
export const vehicleBasicsSchema = z.object({
  make: requiredText('Make', LIMITS.MAKE),
  model: requiredText('Model', LIMITS.MODEL),
  variant: optionalText('Variant', LIMITS.VARIANT_MAX),
  year: yearSchema,
  category: z.enum(VEHICLE_CATEGORIES, 'Choose a category.'),
  transmission: z.enum(TRANSMISSIONS, 'Choose a transmission.'),
  fuel: z.enum(FUEL_TYPES, 'Choose a fuel type.'),
  seats: intInRange('Seats', LIMITS.SEATS),
  bags: intInRange('Bags', LIMITS.BAGS),
  description: optionalText('Description', LIMITS.DESCRIPTION_MAX),
  city: citySchema,
  pickupArea: areaSchema,
});

const pricingShape = {
  pricePerDay: intInRange('Price per day', LIMITS.PRICE_PER_DAY, { money: true }),
  driverOption: z.enum(DRIVER_OPTION_VALUES, 'Choose self-drive, with driver or both.'),
  driverFeePerDay: intInRange('Driver fee per day', LIMITS.DRIVER_FEE_PER_DAY, {
    money: true,
  })
    .nullable()
    .optional(),
  weeklyDiscountPct: intInRange('Weekly discount', LIMITS.DISCOUNT_PCT, { unit: '%' }),
  monthlyDiscountPct: intInRange('Monthly discount', LIMITS.DISCOUNT_PCT, { unit: '%' }),
  depositAmount: intInRange('Deposit', LIMITS.DEPOSIT, { money: true }),
  kmPerDay: intInRange('Km per day', LIMITS.KM_PER_DAY, { unit: ' km' }),
  extraKmFee: intInRange('Extra-km fee', LIMITS.EXTRA_KM_FEE, { money: true }),
  instantBook: z.boolean('Choose instant book or request to book.'),
};

/**
 * A driver fee is required when the car can be rented with a driver.
 * @param {{ driverOption?: string, driverFeePerDay?: number | null }} value
 * @param {z.RefinementCtx} ctx
 */
export function refineDriverFee(value, ctx) {
  const needsFee =
    value.driverOption === DRIVER_OPTIONS.DRIVER || value.driverOption === DRIVER_OPTIONS.BOTH;
  if (needsFee && value.driverFeePerDay == null) {
    ctx.addIssue({
      code: 'custom',
      path: ['driverFeePerDay'],
      message: 'Enter a driver fee per day for cars offered with a driver.',
    });
  }
}

/** Step 2: Pricing and terms. */
export const vehiclePricingSchema = z.object(pricingShape).superRefine(refineDriverFee);

/** Terms a dealership can preset for its new cars (everything on step 2 but the price). */
export const VEHICLE_TERM_KEYS = Object.freeze([
  'driverOption',
  'driverFeePerDay',
  'weeklyDiscountPct',
  'monthlyDiscountPct',
  'depositAmount',
  'kmPerDay',
  'extraKmFee',
  'instantBook',
]);

const ruleSchema = z
  .object({
    ruleKey: z.enum(RULE_KEY_VALUES, 'Choose a rule.'),
    customText: optionalText('Rule text', LIMITS.RULE_CUSTOM_TEXT.max),
    fineAmount: intInRange('Fine', LIMITS.RULE_FINE, { money: true }).nullable().optional(),
  })
  .superRefine((rule, ctx) => {
    const text = rule.customText ?? '';
    if (rule.ruleKey === RULE_KEYS.CUSTOM && text.length < LIMITS.RULE_CUSTOM_TEXT.min) {
      ctx.addIssue({
        code: 'custom',
        path: ['customText'],
        message: `Describe the custom rule in at least ${LIMITS.RULE_CUSTOM_TEXT.min} characters.`,
      });
    }
  });

/** PUT /dealer/vehicles/:id/features: the full set of feature ids. */
export const vehicleFeaturesSchema = z.object({
  featureIds: z
    .array(uuidSchema)
    .max(LIMITS.FEATURES_MAX, `Pick at most ${LIMITS.FEATURES_MAX} features.`)
    .refine((ids) => new Set(ids).size === ids.length, 'Each feature can be picked once.'),
});

/** PUT /dealer/vehicles/:id/rules: the full set of rules. Standard rules once each. */
export const vehicleRulesSchema = z.object({
  rules: z
    .array(ruleSchema)
    .max(LIMITS.RULES_MAX, `Add at most ${LIMITS.RULES_MAX} rules.`)
    .superRefine((rules, ctx) => {
      const seen = new Set();
      rules.forEach((rule, index) => {
        if (rule.ruleKey === RULE_KEYS.CUSTOM) return;
        if (seen.has(rule.ruleKey)) {
          ctx.addIssue({
            code: 'custom',
            path: [index, 'ruleKey'],
            message: 'Each standard rule can be added once.',
          });
        }
        seen.add(rule.ruleKey);
      });
    }),
});

/**
 * PUT /dealer/dealership/defaults: terms and rules copied into each new car.
 * Every term is optional (null clears it); the driver-fee rule still applies.
 */
export const dealershipDefaultsSchema = z.object({
  terms: z
    .object(
      Object.fromEntries(
        VEHICLE_TERM_KEYS.map((key) => [key, pricingShape[key].nullable().optional()]),
      ),
    )
    .superRefine(refineDriverFee),
  rules: vehicleRulesSchema.shape.rules,
});

/** Step 3: Features and rules. */
export const vehicleFeaturesRulesSchema = z.object({
  ...vehicleFeaturesSchema.shape,
  ...vehicleRulesSchema.shape,
});

/**
 * Everything a car needs before it can be published (photos and the dealership
 * profile are checked by the server).
 */
export const vehiclePublishSchema = z
  .object({ ...vehicleBasicsSchema.shape, ...pricingShape })
  .superRefine(refineDriverFee);

/**
 * PATCH /dealer/vehicles/:id: any subset of step 1 and 2 fields. Cross-field
 * rules (driver fee) are checked by the server against the merged record.
 */
export const vehicleUpdateSchema = z
  .object({ ...vehicleBasicsSchema.shape, ...pricingShape })
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Send at least one field to update.');

/** POST /dealer/vehicles: a new draft may start empty or with any fields. */
export const vehicleDraftCreateSchema = z
  .object({ ...vehicleBasicsSchema.shape, ...pricingShape })
  .partial();

/** PATCH /dealer/vehicles/:id/status */
export const vehicleStatusSchema = z.object({
  status: z.enum(DEALER_VEHICLE_STATUSES, 'Choose active, paused or archived.'),
});

/** PATCH /dealer/vehicles/:id/images/order */
export const imageOrderSchema = z.object({
  imageIds: z
    .array(uuidSchema)
    .min(1, 'Send the photos in their new order.')
    .max(LIMITS.PHOTOS.max, `A car has at most ${LIMITS.PHOTOS.max} photos.`)
    .refine((ids) => new Set(ids).size === ids.length, 'Each photo can appear once.'),
});

/** @typedef {z.infer<typeof vehicleBasicsSchema>} VehicleBasicsInput */
/** @typedef {z.infer<typeof vehiclePricingSchema>} VehiclePricingInput */
/** @typedef {z.infer<typeof vehiclePublishSchema>} VehiclePublishInput */
/** @typedef {z.infer<typeof vehicleUpdateSchema>} VehicleUpdateInput */
/** @typedef {z.infer<typeof dealershipDefaultsSchema>} DealershipDefaultsInput */
