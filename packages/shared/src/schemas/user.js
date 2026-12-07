import { z } from 'zod';

import { LIMITS } from '../constants.js';
import { requiredText } from './common.js';

export const fullNameSchema = requiredText('Full name', LIMITS.FULL_NAME);

export const emailSchema = z
  .string('Enter your email address.')
  .trim()
  .toLowerCase()
  .min(1, 'Enter your email address.')
  .max(LIMITS.EMAIL_MAX, `Email must be at most ${LIMITS.EMAIL_MAX} characters.`)
  .pipe(z.email('Enter a valid email address.'));

/** Passwords are never trimmed: spaces are characters the user chose. */
export const passwordSchema = z
  .string('Enter a password.')
  .min(LIMITS.PASSWORD.min, `Password must be at least ${LIMITS.PASSWORD.min} characters.`)
  .max(LIMITS.PASSWORD.max, `Password must be at most ${LIMITS.PASSWORD.max} characters.`)
  .regex(/[A-Za-z]/, 'Password must include at least one letter.')
  .regex(/\d/, 'Password must include at least one number.');

const PHONE_CHARACTERS = /^\+?[\d\s-]+$/;

/**
 * Phone: digits, spaces, dashes and an optional leading +; 10-15 digits.
 * Stored digits-only, keeping the + when given: "+92 300-1234567" → "+923001234567".
 */
export const phoneSchema = z
  .string('Enter a phone number.')
  .trim()
  .min(1, 'Enter a phone number.')
  .regex(PHONE_CHARACTERS, 'Use digits, spaces, dashes and an optional leading +.')
  .transform((value) => `${value.startsWith('+') ? '+' : ''}${value.replace(/\D/g, '')}`)
  .refine((value) => {
    const digits = value.replace('+', '').length;
    return digits >= LIMITS.PHONE_DIGITS.min && digits <= LIMITS.PHONE_DIGITS.max;
  }, `Enter ${LIMITS.PHONE_DIGITS.min} to ${LIMITS.PHONE_DIGITS.max} digits.`);

/** Optional phone (customers): '' or null clears it, missing leaves it unchanged. */
export const optionalPhoneSchema = z.preprocess(
  (value) => (value === '' ? null : value),
  phoneSchema.nullable().optional(),
);

/** PATCH /users/me */
export const profileUpdateSchema = z.object({
  fullName: fullNameSchema,
  phone: optionalPhoneSchema,
});

/** PATCH /users/me/password */
export const passwordChangeSchema = z.object({
  currentPassword: z.string('Enter your current password.').min(1, 'Enter your current password.'),
  newPassword: passwordSchema,
});

/** @typedef {z.infer<typeof profileUpdateSchema>} ProfileUpdateInput */
/** @typedef {z.infer<typeof passwordChangeSchema>} PasswordChangeInput */

/** The first admin and any later one, created from the command line (npm run admin:create). */
export const adminAccountSchema = z.object({
  fullName: fullNameSchema,
  email: emailSchema,
  password: passwordSchema.min(
    LIMITS.ADMIN_PASSWORD_MIN,
    `Admin passwords must be at least ${LIMITS.ADMIN_PASSWORD_MIN} characters.`,
  ),
});
