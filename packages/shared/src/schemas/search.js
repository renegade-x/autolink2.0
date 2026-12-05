/**
 * Query-string schemas for public reads. Values arrive as strings; these coerce them.
 */
import { z } from 'zod';

import {
  DEFAULT_SEARCH_SORT,
  FUEL_TYPES,
  LIMITS,
  RENTAL_KIND_VALUES,
  SEARCH_SORTS,
  TRANSMISSIONS,
  VEHICLE_CATEGORIES,
} from '../constants.js';
import {
  bothOrNeitherRefinement,
  dateRangeRefinement,
  isoDateSchema,
  optionalQuery,
  paginationQuerySchema,
  queryInt,
  queryList,
  uuidSchema,
} from './common.js';
import { citySchema } from './dealership.js';

const FEATURE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TRIP_LABELS = ['pickup date', 'return date'];

/** GET /vehicles */
export const vehicleSearchQuerySchema = z
  .object({
    city: optionalQuery(citySchema),
    from: optionalQuery(isoDateSchema),
    to: optionalQuery(isoDateSchema),
    driver: optionalQuery(z.enum(RENTAL_KIND_VALUES, 'Choose self-drive or with driver.')),
    category: queryList(
      z.enum(VEHICLE_CATEGORIES, 'Unknown category.'),
      VEHICLE_CATEGORIES.length,
      'categories',
    ),
    transmission: queryList(
      z.enum(TRANSMISSIONS, 'Unknown transmission.'),
      TRANSMISSIONS.length,
      'transmissions',
    ),
    fuel: queryList(z.enum(FUEL_TYPES, 'Unknown fuel type.'), FUEL_TYPES.length, 'fuel types'),
    seatsMin: queryInt('Minimum seats', LIMITS.SEATS),
    priceMin: queryInt('Minimum price', LIMITS.PRICE_PER_DAY),
    priceMax: queryInt('Maximum price', LIMITS.PRICE_PER_DAY),
    features: queryList(
      z.string().regex(FEATURE_SLUG, 'Unknown feature.'),
      LIMITS.FEATURES_MAX,
      'features',
    ),
    instantBook: optionalQuery(z.stringbool('Instant book must be true or false.')),
    sort: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.enum(SEARCH_SORTS, 'Unknown sort order.').default(DEFAULT_SEARCH_SORT),
    ),
    ...paginationQuerySchema.shape,
  })
  .superRefine(bothOrNeitherRefinement())
  .superRefine(
    dateRangeRefinement({
      maxDays: LIMITS.RENTAL_DAYS.max,
      notBeforeToday: true,
      labels: TRIP_LABELS,
    }),
  )
  .superRefine((value, ctx) => {
    if (value.priceMin != null && value.priceMax != null && value.priceMin > value.priceMax) {
      ctx.addIssue({
        code: 'custom',
        path: ['priceMax'],
        message: 'Maximum price must be at least the minimum price.',
      });
    }
  });

/** GET /vehicles/compare?ids=a,b,c */
export const compareQuerySchema = z.object({
  ids: z.preprocess(
    (value) => value ?? [],
    queryList(uuidSchema, LIMITS.COMPARE.max, 'cars to compare').pipe(
      z
        .array(uuidSchema)
        .min(
          LIMITS.COMPARE.min,
          `Pick ${LIMITS.COMPARE.min} or ${LIMITS.COMPARE.max} cars to compare.`,
        ),
    ),
  ),
});

/**
 * A required from/to query pair with a maximum length.
 * @param {number} maxDays
 */
export function dateRangeQuerySchema(maxDays) {
  return z
    .object({ from: isoDateSchema, to: isoDateSchema })
    .superRefine(dateRangeRefinement({ maxDays }));
}

/** GET /vehicles/:id/availability */
export const availabilityQuerySchema = dateRangeQuerySchema(LIMITS.AVAILABILITY_RANGE_MAX_DAYS);

/** @typedef {z.infer<typeof vehicleSearchQuerySchema>} VehicleSearchQuery */
