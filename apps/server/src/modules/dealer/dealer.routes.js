import { calendarQuerySchema, earningsQuerySchema, ROLES } from '@autolink/shared';
import { Router } from 'express';

import { requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './dealer.controller.js';

export const dealerRouter = Router();

const dealer = requireRole(ROLES.DEALER);

dealerRouter.get('/dealer/overview', dealer, controller.overview);
dealerRouter.get(
  '/dealer/calendar',
  dealer,
  validate({ query: calendarQuerySchema }),
  controller.calendar,
);
dealerRouter.get(
  '/dealer/earnings',
  dealer,
  validate({ query: earningsQuerySchema }),
  controller.earnings,
);
dealerRouter.get(
  '/dealer/earnings.csv',
  dealer,
  validate({ query: earningsQuerySchema }),
  controller.earningsDownload,
);
