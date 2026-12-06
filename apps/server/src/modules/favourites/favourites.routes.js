import { ROLES, uuidParams } from '@autolink/shared';
import { Router } from 'express';

import { requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { list, remove, save } from './favourites.controller.js';

export const favouritesRouter = Router();

const customer = requireRole(ROLES.CUSTOMER);
const byVehicle = validate({ params: uuidParams('vehicleId') });

favouritesRouter.get('/favourites', customer, list);
favouritesRouter.put('/favourites/:vehicleId', customer, byVehicle, save);
favouritesRouter.delete('/favourites/:vehicleId', customer, byVehicle, remove);
