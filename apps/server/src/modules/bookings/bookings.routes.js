import { bookingCreateSchema, ROLES, uuidParams } from '@autolink/shared';
import { Router } from 'express';

import { requireRole } from '../../middleware/auth.js';
import { requireIdempotencyKey } from '../../middleware/idempotency.js';
import { bookingLimiter } from '../../middleware/rateLimits.js';
import { validate } from '../../middleware/validate.js';
import { create, getOne, getReceipt } from './bookings.controller.js';

export const bookingsRouter = Router();

const idParams = validate({ params: uuidParams('id') });

bookingsRouter.post(
  '/bookings',
  requireRole(ROLES.CUSTOMER),
  bookingLimiter,
  requireIdempotencyKey,
  validate({ body: bookingCreateSchema }),
  create,
);
bookingsRouter.get('/bookings/:id', requireRole(ROLES.CUSTOMER, ROLES.DEALER), idParams, getOne);
bookingsRouter.get('/bookings/:id/receipt', requireRole(ROLES.CUSTOMER), idParams, getReceipt);
