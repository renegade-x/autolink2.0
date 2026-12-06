import { rateLimit } from 'express-rate-limit';

import { AppError } from '../lib/AppError.js';

const FIFTEEN_MINUTES = 15 * 60 * 1000;
const AUTH_ATTEMPTS = 10;
const BOOKING_ATTEMPTS = 20;

/**
 * A per-IP limiter answering 429 RATE_LIMITED through the errorHandler.
 * @param {{ windowMs: number, limit: number, message: string }} options
 */
export function createRateLimiter({ windowMs, limit, message }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => next(new AppError(429, 'RATE_LIMITED', message)),
  });
}

/** Login and sign-up: 10 per 15 minutes per IP each (ARCHITECTURE 6.4). */
export const loginLimiter = createRateLimiter({
  windowMs: FIFTEEN_MINUTES,
  limit: AUTH_ATTEMPTS,
  message: 'Too many sign-in attempts. Please wait 15 minutes and try again.',
});

export const signupLimiter = createRateLimiter({
  windowMs: FIFTEEN_MINUTES,
  limit: AUTH_ATTEMPTS,
  message: 'Too many sign-up attempts. Please wait 15 minutes and try again.',
});

/**
 * Booking creation: 20 per 15 minutes per IP (CLAUDE.md 8). Retries with the
 * same idempotency key count too, which is fine at this size.
 */
export const bookingLimiter = createRateLimiter({
  windowMs: FIFTEEN_MINUTES,
  limit: BOOKING_ATTEMPTS,
  message: 'Too many booking attempts. Please wait 15 minutes and try again.',
});
