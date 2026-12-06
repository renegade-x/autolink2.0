import {
  availabilityQuerySchema,
  blackoutSchema,
  compareQuerySchema,
  fleetQuerySchema,
  imageOrderSchema,
  LIMITS,
  quoteRequestSchema,
  ROLES,
  uuidParams,
  vehicleDraftCreateSchema,
  vehicleFeaturesSchema,
  vehicleRulesSchema,
  vehicleSearchQuerySchema,
  vehicleStatusSchema,
  vehicleUpdateSchema,
} from '@autolink/shared';
import { Router } from 'express';

import { requireRole } from '../../middleware/auth.js';
import { imageList, singleImage } from '../../middleware/upload.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './vehicles.controller.js';

export const vehiclesRouter = Router();

const dealer = requireRole(ROLES.DEALER);
const byId = validate({ params: uuidParams('id') });
const byImageId = validate({ params: uuidParams('id', 'imageId') });
const PATH = '/dealer/vehicles/:id';

vehiclesRouter.get('/features', controller.listFeatures);

// Public catalogue (PRD 5.5-5.7): live cars only.
vehiclesRouter.get('/vehicles', validate({ query: vehicleSearchQuerySchema }), controller.search);
// Before /vehicles/:id, which would read "compare" as an id.
vehiclesRouter.get(
  '/vehicles/compare',
  validate({ query: compareQuerySchema }),
  controller.compare,
);
vehiclesRouter.get('/vehicles/:id', byId, controller.getPublic);
vehiclesRouter.get(
  '/vehicles/:id/availability',
  validate({ params: uuidParams('id'), query: availabilityQuerySchema }),
  controller.availability,
);
vehiclesRouter.get('/vehicles/:id/similar', byId, controller.similar);
vehiclesRouter.get('/dealerships/:id/vehicles', byId, controller.dealershipFleet);
vehiclesRouter.post('/quotes', validate({ body: quoteRequestSchema }), controller.quoteTrip);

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

// Photos (PRD 5.4). Params are checked before multer reads the body.
vehiclesRouter.post(
  `${PATH}/images`,
  dealer,
  byId,
  imageList('photos', LIMITS.PHOTOS.max),
  controller.addImages,
);
vehiclesRouter.patch(
  `${PATH}/images/order`,
  dealer,
  validate({ params: uuidParams('id'), body: imageOrderSchema }),
  controller.reorderImages,
);
vehiclesRouter.patch(`${PATH}/images/:imageId/cover`, dealer, byImageId, controller.setCover);
vehiclesRouter.put(
  `${PATH}/images/:imageId`,
  dealer,
  byImageId,
  singleImage('photo'),
  controller.replaceImage,
);
vehiclesRouter.delete(`${PATH}/images/:imageId`, dealer, byImageId, controller.deleteImage);

// Blackouts (PRD 5.11).
vehiclesRouter.get(`${PATH}/blocks`, dealer, byId, controller.listBlocks);
vehiclesRouter.post(
  `${PATH}/blocks`,
  dealer,
  validate({ params: uuidParams('id'), body: blackoutSchema }),
  controller.createBlock,
);
vehiclesRouter.delete(
  `${PATH}/blocks/:blockId`,
  dealer,
  validate({ params: uuidParams('id', 'blockId') }),
  controller.deleteBlock,
);
