import {
  adminUsersQuerySchema,
  adminUserStatusSchema,
  adminVehiclesQuerySchema,
  ROLES,
  uuidParams,
} from '@autolink/shared';
import { Router } from 'express';

import { requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './admin.controller.js';

export const adminRouter = Router();

const admin = requireRole(ROLES.ADMIN);

adminRouter.get(
  '/admin/users',
  admin,
  validate({ query: adminUsersQuerySchema }),
  controller.listUsers,
);
adminRouter.patch(
  '/admin/users/:id/status',
  admin,
  validate({ params: uuidParams('id'), body: adminUserStatusSchema }),
  controller.changeUserStatus,
);
adminRouter.get(
  '/admin/vehicles',
  admin,
  validate({ query: adminVehiclesQuerySchema }),
  controller.listVehicles,
);
adminRouter.patch(
  '/admin/vehicles/:id/remove',
  admin,
  validate({ params: uuidParams('id') }),
  controller.removeVehicle,
);
