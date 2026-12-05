import { z } from 'zod';

import { LIMITS } from '../constants.js';
import {
  intInRange,
  optionalQuery,
  optionalText,
  paginationQuerySchema,
  queryInt,
  requiredText,
  uuidSchema,
} from './common.js';

const score = (label) => intInRange(label, LIMITS.RATING);

/** POST /bookings/:id/review: overall plus four aspects (PRD 5.12). */
export const reviewCreateSchema = z.object({
  rating: score('Overall rating'),
  cleanliness: score('Cleanliness'),
  condition: score('Condition'),
  communication: score('Communication'),
  value: score('Value'),
  comment: optionalText('Comment', LIMITS.REVIEW_COMMENT_MAX),
});

/** POST /reviews/:id/reply (one per review, editable). */
export const reviewReplySchema = z.object({
  reply: requiredText('Reply', LIMITS.REPLY),
});

/** GET /dealer/reviews */
export const dealerReviewsQuerySchema = z.object({
  vehicleId: optionalQuery(uuidSchema),
  rating: queryInt('Rating', LIMITS.RATING),
  ...paginationQuerySchema.shape,
});

/** @typedef {z.infer<typeof reviewCreateSchema>} ReviewCreateInput */
