/**
 * Admin moderation (PRD 3 and 4, journey 8): list users and listings, suspend or reactivate
 * accounts, remove listings. Removal cancels the car's open bookings as the system.
 */
import { DOMAIN_EVENTS, ERROR_CODES, VEHICLE_STATUSES } from '@autolink/shared';

import { withTransaction } from '../../db/tx.js';
import { conflict, notFound } from '../../lib/AppError.js';
import { events } from '../../lib/events.js';
import { cancelOpenBookingsForVehicle } from '../bookings/index.js';
import { setUserStatus } from '../users/index.js';
import { lockVehicle, markVehicleRemoved } from '../vehicles/index.js';
import * as repo from './admin.repository.js';

/** Stored as each cancelled booking's reason; customers see it on the booking. */
export const REMOVAL_REASON = 'This car was removed from AutoLink.';

const page = ({ items, total }, { page: number, pageSize }) => ({
  items,
  page: number,
  pageSize,
  total,
});

/**
 * @param {{ q?: string, role?: string, status?: string, page: number, pageSize: number }} options
 */
export async function listUsers(options) {
  return page(await repo.listUsers(options), options);
}

/**
 * @param {{ q?: string, status?: string, page: number, pageSize: number }} options
 */
export async function listVehicles(options) {
  return page(await repo.listVehicles(options), options);
}

/**
 * Suspends or reactivates an account; either way its sessions end.
 * @param {string} userId
 * @param {'active' | 'suspended'} status
 */
export function changeUserStatus(userId, status) {
  return setUserStatus(userId, status);
}

/**
 * Removes a listing in one transaction: the car is locked and marked removed,
 * its pending and confirmed bookings are cancelled (payments refunded or voided,
 * customers told) and the dealer is told.
 * @param {string} vehicleId
 * @returns {Promise<{ id: string, status: string, cancelledBookings: number }>}
 */
export function removeVehicle(vehicleId) {
  return withTransaction(async (client) => {
    const vehicle = await lockVehicle(vehicleId, client);
    if (!vehicle) throw notFound('Car not found.');
    if (vehicle.status === VEHICLE_STATUSES.REMOVED) {
      throw conflict('This listing has already been removed.', ERROR_CODES.ALREADY_REMOVED);
    }
    await markVehicleRemoved(vehicleId, client);
    const cancelledBookings = await cancelOpenBookingsForVehicle(vehicleId, REMOVAL_REASON, client);
    await events.emit(
      DOMAIN_EVENTS.VEHICLE_REMOVED,
      { vehicleId, cancelledCount: cancelledBookings },
      client,
    );
    return { id: vehicleId, status: VEHICLE_STATUSES.REMOVED, cancelledBookings };
  });
}
