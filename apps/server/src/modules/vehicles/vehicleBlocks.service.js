/**
 * Blackouts (PRD 5.11, 6): 1-90 days from today, never over a holding booking.
 * Creation locks the car row, like booking creation, so the two cannot race
 * (ARCHITECTURE 7.2); the exclusion constraint stops overlapping blackouts.
 */
import { withTransaction } from '../../db/tx.js';
import { conflict, notFound } from '../../lib/AppError.js';
import { today } from '../../lib/time.js';
import * as repo from './vehicleBlocks.repository.js';
import { assertEditable, loadOwnVehicle } from './vehicles.access.js';

/** @typedef {import('./vehicleBlocks.repository.js').Blackout} Blackout */

/**
 * The car's current and future blackouts.
 * @param {string} userId
 * @param {string} vehicleId
 * @returns {Promise<Blackout[]>}
 */
export async function listVehicleBlocks(userId, vehicleId) {
  await loadOwnVehicle(userId, vehicleId);
  return repo.listBlocks(vehicleId, today());
}

/**
 * Blocks dates on the dealer's car.
 * @param {string} userId
 * @param {string} vehicleId
 * @param {import('@autolink/shared').BlackoutInput} input
 * @returns {Promise<Blackout>}
 */
export function createVehicleBlock(userId, vehicleId, input) {
  return withTransaction(async (client) => {
    const { vehicle } = await loadOwnVehicle(userId, vehicleId, { lock: true }, client);
    assertEditable(vehicle);
    if (await repo.hasHoldingBooking(vehicleId, input.startDate, input.endDate, client)) {
      throw conflict(
        'These dates overlap a booking or request. Choose dates the car is free.',
        'BLACKOUT_OVER_BOOKING',
      );
    }
    return repo.insertBlock(vehicleId, input, client);
  });
}

/**
 * Removes a blackout so the dates can be booked again.
 * @param {string} userId
 * @param {string} vehicleId
 * @param {string} blockId
 */
export async function deleteVehicleBlock(userId, vehicleId, blockId) {
  return withTransaction(async (client) => {
    await loadOwnVehicle(userId, vehicleId, { lock: true }, client);
    if (!(await repo.deleteBlock(vehicleId, blockId, client))) {
      throw notFound('Blocked dates not found.');
    }
  });
}
