import {
  dealerReviewsQuerySchema,
  paginationQuerySchema,
  reviewCreateSchema,
  reviewReplySchema,
  ROLES,
  uuidParams,
} from '@autolink/shared';
import { Router } from 'express';

import { requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './reviews.controller.js';

export const reviewsRouter = Router();

const byId = uuidParams('id');

reviewsRouter.post(
  '/bookings/:id/review',
  requireRole(ROLES.CUSTOMER),
  validate({ params: byId, body: reviewCreateSchema }),
  controller.create,
);
reviewsRouter.post(
  '/reviews/:id/reply',
  requireRole(ROLES.DEALER),
  validate({ params: byId, body: reviewReplySchema }),
  controller.reply,
);
reviewsRouter.get(
  '/vehicles/:id/reviews',
  validate({ params: byId, query: paginationQuerySchema }),
  controller.listForVehicle,
);
reviewsRouter.get(
  '/dealerships/:id/reviews',
  validate({ params: byId, query: paginationQuerySchema }),
  controller.listForDealership,
);
reviewsRouter.get(
  '/dealer/reviews',
  requireRole(ROLES.DEALER),
  validate({ query: dealerReviewsQuerySchema }),
  controller.listForDealer,
);
