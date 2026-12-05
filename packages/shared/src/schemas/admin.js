import { z } from 'zod';

import { LIMITS, ROLE_VALUES, USER_STATUSES, VEHICLE_STATUS_VALUES } from '../constants.js';
import { optionalQuery, paginationQuerySchema } from './common.js';

const searchText = optionalQuery(
  z
    .string()
    .trim()
    .max(LIMITS.SEARCH_TEXT_MAX, `Search must be at most ${LIMITS.SEARCH_TEXT_MAX} characters.`),
);

/** GET /admin/users */
export const adminUsersQuerySchema = z.object({
  q: searchText,
  role: optionalQuery(z.enum(ROLE_VALUES, 'Unknown role.')),
  status: optionalQuery(z.enum(USER_STATUSES, 'Unknown status.')),
  ...paginationQuerySchema.shape,
});

/** PATCH /admin/users/:id/status */
export const adminUserStatusSchema = z.object({
  status: z.enum(USER_STATUSES, 'Choose active or suspended.'),
});

/** GET /admin/vehicles */
export const adminVehiclesQuerySchema = z.object({
  q: searchText,
  status: optionalQuery(z.enum(VEHICLE_STATUS_VALUES, 'Unknown status.')),
  ...paginationQuerySchema.shape,
});
