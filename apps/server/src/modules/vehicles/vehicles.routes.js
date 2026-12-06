import {
  fleetQuerySchema,
  ROLES,
  uuidParams,
  vehicleDraftCreateSchema,
  vehicleFeaturesSchema,
  vehicleRulesSchema,
  vehicleStatusSchema,
  vehicleUpdateSchema,
} from '@autolink/shared';
import { Router } from 'express';

import { requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './vehicles.controller.js';

export const vehiclesRouter = Router();

const dealer = requireRole(ROLES.DEALER);
const byId = validate({ params: uuidParams('id') });
const PATH = '/dealer/vehicles/:id';

vehiclesRouter.get('/features', controller.listFeatures);

vehiclesRouter.get(
  '/dealer/vehicles',
  dealer,
  validate({ query: fleetQuerySchema }),
  controller.listMine,
);
vehiclesRouter.post(
  '/dealer/vehicles',
  dealer,
  validate({ body: vehicleDraftCreateSchema }),
  controller.createDraft,
);
vehiclesRouter.get(PATH, dealer, byId, controller.getMine);
vehiclesRouter.patch(
  PATH,
  dealer,
  validate({ params: uuidParams('id'), body: vehicleUpdateSchema }),
  controller.update,
);
vehiclesRouter.put(
  `${PATH}/features`,
  dealer,
  validate({ params: uuidParams('id'), body: vehicleFeaturesSchema }),
  controller.setFeatures,
);
vehiclesRouter.put(
  `${PATH}/rules`,
  dealer,
  validate({ params: uuidParams('id'), body: vehicleRulesSchema }),
  controller.setRules,
);
vehiclesRouter.post(`${PATH}/publish`, dealer, byId, controller.publish);
vehiclesRouter.patch(
  `${PATH}/status`,
  dealer,
  validate({ params: uuidParams('id'), body: vehicleStatusSchema }),
  controller.changeStatus,
);
vehiclesRouter.post(`${PATH}/duplicate`, dealer, byId, controller.duplicate);
