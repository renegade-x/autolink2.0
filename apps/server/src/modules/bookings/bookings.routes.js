import {
  bookingCreateSchema,
  bookingListQuerySchema,
  bookingStatusChangeSchema,
  dealerBookingsQuerySchema,
  ROLES,
  uuidParams,
} from '@autolink/shared';
import { Router } from 'express';

import { requireRole } from '../../middleware/auth.js';
import { requireIdempotencyKey } from '../../middleware/idempotency.js';
import { bookingLimiter } from '../../middleware/rateLimits.js';
import { validate } from '../../middleware/validate.js';
import {
  changeStatus,
  create,
  getOne,
  getReceipt,
  listDealerBookings,
  listMine,
  listRequests,
} from './bookings.controller.js';

export const bookingsRouter = Router();

const customer = requireRole(ROLES.CUSTOMER);
const dealer = requireRole(ROLES.DEALER);
const eitherSide = requireRole(ROLES.CUSTOMER, ROLES.DEALER);
const idParams = validate({ params: uuidParams('id') });

bookingsRouter.post(
  '/bookings',
  customer,
  bookingLimiter,
  requireIdempotencyKey,
  validate({ body: bookingCreateSchema }),
  create,
);
bookingsRouter.get('/bookings', customer, validate({ query: bookingListQuerySchema }), listMine);
bookingsRouter.get('/bookings/:id', eitherSide, idParams, getOne);
bookingsRouter.post(
  '/bookings/:id/status',
  eitherSide,
  validate({ params: uuidParams('id'), body: bookingStatusChangeSchema }),
  changeStatus,
);
bookingsRouter.get('/bookings/:id/receipt', customer, idParams, getReceipt);
bookingsRouter.get('/dealer/requests', dealer, listRequests);
bookingsRouter.get(
  '/dealer/bookings',
  dealer,
  validate({ query: dealerBookingsQuerySchema }),
  listDealerBookings,
);
