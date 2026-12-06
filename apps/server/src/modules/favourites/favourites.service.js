/**
 * Saved cars (PRD 5.12). Only live cars can be saved or are listed; a saved car
 * that is paused or removed stays saved and shows again when it is live.
 */
import { notFound } from '../../lib/AppError.js';
import { getVehicleCards } from '../vehicles/index.js';
import * as repo from './favourites.repository.js';

/**
 * GET /favourites: the customer's live saved cars as search cards, newest save first.
 * @param {string} userId
 */
export async function listFavourites(userId) {
  const items = await getVehicleCards(await repo.listFavouriteIds(userId));
  return { items, total: items.length };
}

/**
 * PUT /favourites/:vehicleId (idempotent). 404 for a car that is not live.
 * @param {string} userId
 * @param {string} vehicleId
 */
export async function saveFavourite(userId, vehicleId) {
  const [car] = await getVehicleCards([vehicleId]);
  if (!car) throw notFound('This car is not available. It may have been removed.');
  await repo.addFavourite(userId, vehicleId);
}

/**
 * DELETE /favourites/:vehicleId (idempotent).
 * @param {string} userId
 * @param {string} vehicleId
 */
export const removeFavourite = (userId, vehicleId) => repo.removeFavourite(userId, vehicleId);
