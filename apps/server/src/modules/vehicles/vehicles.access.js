/**
 * Ownership and edit checks shared by the car and photo services.
 */
import { isVehicleEditable } from '@autolink/shared';

import { conflict, forbidden, notFound } from '../../lib/AppError.js';
import { getDealershipForOwner } from '../dealerships/index.js';
import * as repo from './vehicles.repository.js';

/**
 * Loads a car for its owning dealer: 404 if it does not exist, 403 if another
 * dealership owns it.
 * @param {string} userId
 * @param {string} vehicleId
 * @param {{ lock?: boolean }} [options]
 */
export async function loadOwnVehicle(userId, vehicleId, options, client) {
  const dealership = await getDealershipForOwner(userId, client);
  const vehicle = await repo.findVehicle(vehicleId, options, client);
  if (!vehicle) throw notFound('Car not found.');
  if (vehicle.dealershipId !== dealership.id)
    throw forbidden('This car belongs to another dealership.');
  return { vehicle, dealership };
}

/** Archived (and admin-removed) cars cannot be changed until they are unarchived. */
export function assertEditable(vehicle) {
  if (!isVehicleEditable(vehicle.status)) {
    throw conflict('Unarchive this car before editing it.', 'VEHICLE_READ_ONLY');
  }
}
