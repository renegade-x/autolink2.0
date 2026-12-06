import { dealershipDefaultsSchema, dealershipSchema, ROLES, uuidParams } from '@autolink/shared';
import { Router } from 'express';

import { requireRole } from '../../middleware/auth.js';
import { singleImage } from '../../middleware/upload.js';
import { validate } from '../../middleware/validate.js';
import {
  getMine,
  getPublic,
  updateMine,
  updateMyDefaults,
  uploadMyLogo,
} from './dealerships.controller.js';

export const dealershipsRouter = Router();

const dealer = requireRole(ROLES.DEALER);

dealershipsRouter.get('/dealer/dealership', dealer, getMine);
dealershipsRouter.put(
  '/dealer/dealership',
  dealer,
  validate({ body: dealershipSchema }),
  updateMine,
);
dealershipsRouter.post('/dealer/dealership/logo', dealer, singleImage('logo'), uploadMyLogo);
dealershipsRouter.put(
  '/dealer/dealership/defaults',
  dealer,
  validate({ body: dealershipDefaultsSchema }),
  updateMyDefaults,
);
dealershipsRouter.get('/dealerships/:id', validate({ params: uuidParams('id') }), getPublic);
