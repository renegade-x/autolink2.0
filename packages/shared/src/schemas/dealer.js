/**
 * Dealer dashboard inputs: blackouts, fleet calendar and earnings ranges.
 */
import { z } from 'zod';

import { LIMITS } from '../constants.js';
import { dateRangeRefinement, isoDateSchema, optionalText } from './common.js';
import { dateRangeQuerySchema } from './search.js';

/** POST /dealer/vehicles/:id/blocks: 1-90 days, from today (Asia/Karachi). */
export const blackoutSchema = z
  .object({
    startDate: isoDateSchema,
    endDate: isoDateSchema,
    reason: optionalText('Reason', LIMITS.BLACKOUT_REASON_MAX),
  })
  .superRefine(
    dateRangeRefinement({
      fromKey: 'startDate',
      toKey: 'endDate',
      maxDays: LIMITS.BLACKOUT_DAYS.max,
      notBeforeToday: true,
    }),
  );

/** GET /dealer/calendar */
export const calendarQuerySchema = dateRangeQuerySchema(LIMITS.CALENDAR_RANGE_MAX_DAYS);

export const EARNINGS_GROUPINGS = Object.freeze(['month']);

/** GET /dealer/earnings and /dealer/earnings.csv */
export const earningsQuerySchema = z
  .object({
    from: isoDateSchema,
    to: isoDateSchema,
    groupBy: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.enum(EARNINGS_GROUPINGS, 'Unknown grouping.').default('month'),
    ),
  })
  .superRefine(dateRangeRefinement({ maxDays: LIMITS.EARNINGS_RANGE_MAX_DAYS }));

/** @typedef {z.infer<typeof blackoutSchema>} BlackoutInput */
