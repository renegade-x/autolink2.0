/**
 * Quotes, booking creation (with simulated card), status changes and list queries.
 */
import { z } from 'zod';

import {
  BOOKING_STATUSES,
  BOOKING_STATUS_VALUES,
  BOOKING_TABS,
  BOOKING_TAB_VALUES,
  LIMITS,
  PAYMENT_METHODS,
  PAYMENT_METHOD_VALUES,
} from '../constants.js';
import { todayInKarachi } from '../dates.js';
import {
  dateRangeRefinement,
  intInRange,
  isoDateSchema,
  optionalQuery,
  paginationQuerySchema,
  reasonSchema,
  uuidSchema,
} from './common.js';

const TRIP_LABELS = ['pickup date', 'return date'];
const tripRangeRefinement = dateRangeRefinement({
  maxDays: LIMITS.RENTAL_DAYS.max,
  notBeforeToday: true,
  labels: TRIP_LABELS,
});

const tripShape = {
  vehicleId: uuidSchema,
  from: isoDateSchema,
  to: isoDateSchema,
  withDriver: z.boolean('Choose self-drive or with driver.').default(false),
};

/** POST /quotes */
export const quoteRequestSchema = z.object(tripShape).superRefine(tripRangeRefinement);

/**
 * Luhn checksum, so only well-formed test numbers pass the simulated payment.
 * @param {string} digits
 */
export function passesLuhn(digits) {
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    let digit = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

const EXPIRY_PATTERN = /^(0[1-9]|1[0-2])\/(\d{2})$/;

/** Card expiry "MM/YY", valid through the end of that month (Asia/Karachi). */
const expirySchema = z
  .string('Enter the expiry date.')
  .trim()
  .regex(EXPIRY_PATTERN, 'Enter the expiry as MM/YY.')
  .refine((value) => {
    // zod 4 keeps running checks after a failed regex; that failure is already reported.
    const match = EXPIRY_PATTERN.exec(value);
    if (!match) return true;
    const [, month, year] = match;
    const expiryMonth = `20${year}-${month}`;
    return expiryMonth >= todayInKarachi().slice(0, 7);
  }, 'This card has expired.');

/**
 * Simulated card form (client form validation and server re-check). The server
 * keeps only the last 4 digits: see bookingCreateSchema.
 */
export const cardSchema = z.object({
  number: z
    .string('Enter the card number.')
    .transform((value) => value.replace(/[\s-]/g, ''))
    .pipe(
      z
        .string()
        .min(1, 'Enter the card number.')
        .regex(/^\d+$/, 'Card number must contain only digits.')
        .min(LIMITS.CARD_NUMBER_DIGITS.min, 'Card number is too short.')
        .max(LIMITS.CARD_NUMBER_DIGITS.max, 'Card number is too long.')
        .refine(passesLuhn, 'Check the card number.'),
    ),
  expiry: expirySchema,
  cvc: z
    .string('Enter the security code.')
    .trim()
    .regex(/^\d{3,4}$/, 'Enter the 3 or 4 digit security code.'),
  nameOnCard: z
    .string('Enter the name on the card.')
    .trim()
    .min(LIMITS.CARD_NAME.min, 'Enter the name on the card.')
    .max(LIMITS.CARD_NAME.max, `Name must be at most ${LIMITS.CARD_NAME.max} characters.`),
});

/**
 * POST /bookings (server). Output replaces the card with `cardLast4` so the full
 * number never travels further than validation. The client form uses cardSchema.
 */
export const bookingCreateSchema = z
  .object({
    ...tripShape,
    paymentMethod: z.enum(PAYMENT_METHOD_VALUES, 'Choose card or cash at pickup.'),
    card: cardSchema.optional(),
  })
  .superRefine(tripRangeRefinement)
  .superRefine((value, ctx) => {
    if (value.paymentMethod === PAYMENT_METHODS.CARD && !value.card) {
      ctx.addIssue({ code: 'custom', path: ['card'], message: 'Enter your card details.' });
    }
  })
  .transform(({ card, ...booking }) => ({
    ...booking,
    cardLast4: booking.paymentMethod === PAYMENT_METHODS.CARD ? card.number.slice(-4) : null,
  }));

/** Idempotency-Key request header for POST /bookings. */
export const idempotencyKeySchema = z.uuid('Idempotency-Key header must be a UUID.');

/** Statuses a person can request through POST /bookings/:id/status. */
export const REQUESTABLE_STATUSES = Object.freeze([
  BOOKING_STATUSES.CONFIRMED,
  BOOKING_STATUSES.DECLINED,
  BOOKING_STATUSES.CANCELLED,
  BOOKING_STATUSES.ACTIVE,
  BOOKING_STATUSES.COMPLETED,
]);

/**
 * POST /bookings/:id/status. Whether a reason or odometer is required depends on
 * the transition: the server checks it with findTransition().
 */
export const bookingStatusChangeSchema = z.object({
  to: z.enum(REQUESTABLE_STATUSES, 'This status cannot be set directly.'),
  reason: reasonSchema.optional(),
  odometer: intInRange('Odometer', LIMITS.ODOMETER, { unit: ' km' }).optional(),
});

/** GET /bookings?tab= (customer) */
export const bookingListQuerySchema = z.object({
  tab: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.enum(BOOKING_TAB_VALUES, 'Unknown tab.').default(BOOKING_TABS.UPCOMING),
  ),
  ...paginationQuerySchema.shape,
});

/** GET /dealer/bookings */
export const dealerBookingsQuerySchema = z
  .object({
    status: optionalQuery(z.enum(BOOKING_STATUS_VALUES, 'Unknown status.')),
    vehicleId: optionalQuery(uuidSchema),
    from: optionalQuery(isoDateSchema),
    to: optionalQuery(isoDateSchema),
    ...paginationQuerySchema.shape,
  })
  .superRefine((value, ctx) => {
    if (value.from && value.to && value.to < value.from) {
      ctx.addIssue({
        code: 'custom',
        path: ['to'],
        message: 'The end date must be on or after the start date.',
      });
    }
  });

/** @typedef {z.infer<typeof quoteRequestSchema>} QuoteRequest */
/** @typedef {z.infer<typeof bookingCreateSchema>} BookingCreateInput */
/** @typedef {z.infer<typeof bookingStatusChangeSchema>} BookingStatusChangeInput */
