import { z } from 'zod';

import { SIGNUP_ROLES } from '../constants.js';
import { emailSchema, fullNameSchema, optionalPhoneSchema, passwordSchema } from './user.js';

/** POST /auth/signup: customer or dealer (admin is seeded only). */
export const signupSchema = z.object({
  fullName: fullNameSchema,
  email: emailSchema,
  password: passwordSchema,
  role: z.enum(SIGNUP_ROLES, 'Choose customer or dealer.'),
  phone: optionalPhoneSchema,
});

/**
 * POST /auth/login. The password is only checked for presence: its rules must not
 * leak through login errors.
 */
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string('Enter your password.').min(1, 'Enter your password.'),
  remember: z.boolean().default(false),
});

/** @typedef {z.infer<typeof signupSchema>} SignupInput */
/** @typedef {z.infer<typeof loginSchema>} LoginInput */
