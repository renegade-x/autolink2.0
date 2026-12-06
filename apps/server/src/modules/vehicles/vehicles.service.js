/**
 * Vehicles, dealer side (PRD 5.3): drafts, step-by-step edits, features, rules,
 * publish checks, status changes, duplicate and the fleet list.
 */
import {
  BLOCKING_BOOKING_STATUSES,
  canDealerChangeVehicleStatus,
  LIMITS,
  monthRange,
  refineDriverFee,
  statusNeedsNoOpenBookings,
  statusNeedsPublishChecks,
  VEHICLE_STATUSES,
  vehiclePublishSchema,
} from '@autolink/shared';

import { withTransaction } from '../../db/tx.js';
import { conflict, unprocessable } from '../../lib/AppError.js';
import { getStorage } from '../../lib/storage.js';
import { today } from '../../lib/time.js';
import { fleetUtilisation } from '../dealer/index.js';
import { getDealershipForOwner, getDefaults } from '../dealerships/index.js';
import { assertEditable, loadOwnVehicle } from './vehicles.access.js';
import { toDetail } from './vehicles.detail.js';
import * as repo from './vehicles.repository.js';

/** @typedef {import('./vehicles.repository.js').Vehicle} Vehicle */
/** @typedef {{ path: string, message: string }} Detail */

const PROFILE_MESSAGE = 'Complete your dealership profile first.';

const imageUrl = (key) => (key ? getStorage().url(key) : null);

/** The shared driver-fee rule, run on a merged record. @returns {Detail[]} */
function driverFeeIssues(values) {
  const issues = [];
  refineDriverFee(values, {
    addIssue: ({ path, message }) => issues.push({ path: path.join('.'), message }),
  });
  return issues;
}

/**
 * Why the car cannot go live yet (PRD 5.2, 5.3, 6). Empty when it can.
 * @returns {Promise<Detail[]>}
 */
async function publishBlockers(vehicle, dealership, client) {
  const details = [];
  if (dealership.missing.length > 0) details.push({ path: 'dealership', message: PROFILE_MESSAGE });
  const { photoCount } = await repo.findPhotoSummary(vehicle.id, client);
  if (photoCount < LIMITS.PHOTOS.min) {
    details.push({ path: 'photos', message: 'Add at least one photo of the car.' });
  }
  const result = vehiclePublishSchema.safeParse(vehicle);
  if (!result.success) {
    details.push(
      ...result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
  return details;
}

async function assertReadyToGoLive(vehicle, dealership, client) {
  const details = await publishBlockers(vehicle, dealership, client);
  if (details.length > 0) {
    throw unprocessable('This car is not ready to go live yet.', details, 'VEHICLE_NOT_READY');
  }
}

/** @returns {Promise<{ id: string, group: string, name: string, slug: string }[]>} */
export function listFeatures() {
  return repo.listFeatures();
}

/**
 * New draft, prefilled with the dealership's city, area and default terms and rules.
 * @param {string} userId
 * @param {Record<string, any>} input any listing fields (validated)
 */
export async function createDraft(userId, input) {
  return withTransaction(async (client) => {
    const dealership = await getDealershipForOwner(userId, client);
    if (dealership.missing.length > 0) {
      throw unprocessable(
        PROFILE_MESSAGE,
        [{ path: 'dealership', message: PROFILE_MESSAGE }],
        'DEALERSHIP_INCOMPLETE',
      );
    }
    const defaults = await getDefaults(dealership.id, client);
    const presetTerms = Object.fromEntries(
      Object.entries(defaults.terms).filter(([, value]) => value !== null),
    );
    const fields = { city: dealership.city, pickupArea: dealership.area, ...presetTerms, ...input };
    const issues = driverFeeIssues(fields);
    if (issues.length > 0) throw unprocessable(issues[0].message, issues);

    const vehicle = await repo.insertVehicle(dealership.id, fields, VEHICLE_STATUSES.DRAFT, client);
    await repo.replaceVehicleRules(vehicle.id, defaults.rules, client);
    return toDetail(vehicle, client);
  });
}

/**
 * @param {string} userId
 * @param {string} vehicleId
 */
export async function getDealerVehicle(userId, vehicleId) {
  const { vehicle } = await loadOwnVehicle(userId, vehicleId);
  return toDetail(vehicle);
}

/**
 * Saves any step 1-2 fields. Drafts may stay incomplete; a live or paused car must
 * stay complete after the change.
 * @param {string} userId
 * @param {string} vehicleId
 * @param {Record<string, any>} patch
 */
export async function updateDealerVehicle(userId, vehicleId, patch) {
  return withTransaction(async (client) => {
    const { vehicle } = await loadOwnVehicle(userId, vehicleId, { lock: true }, client);
    assertEditable(vehicle);
    const merged = { ...vehicle, ...patch };
    const issues =
      vehicle.status === VEHICLE_STATUSES.DRAFT
        ? driverFeeIssues(merged)
        : (vehiclePublishSchema.safeParse(merged).error?.issues ?? []).map((i) => ({
            path: i.path.join('.'),
            message: i.message,
          }));
    if (issues.length > 0) throw unprocessable(issues[0].message, issues);
    return toDetail(await repo.updateVehicle(vehicleId, patch, client), client);
  });
}

/**
 * @param {string} userId
 * @param {string} vehicleId
 * @param {string[]} featureIds the full set
 */
export async function setVehicleFeatures(userId, vehicleId, featureIds) {
  return withTransaction(async (client) => {
    const { vehicle } = await loadOwnVehicle(userId, vehicleId, { lock: true }, client);
    assertEditable(vehicle);
    const known = new Set(await repo.findExistingFeatureIds(featureIds, client));
    if (featureIds.some((id) => !known.has(id))) {
      const message = 'Pick features from the list.';
      throw unprocessable(message, [{ path: 'featureIds', message }]);
    }
    await repo.replaceVehicleFeatures(vehicleId, featureIds, client);
    return toDetail(vehicle, client);
  });
}

/**
 * @param {string} userId
 * @param {string} vehicleId
 * @param {{ ruleKey: string, customText?: string | null, fineAmount?: number | null }[]} rules
 */
export async function setVehicleRules(userId, vehicleId, rules) {
  return withTransaction(async (client) => {
    const { vehicle } = await loadOwnVehicle(userId, vehicleId, { lock: true }, client);
    assertEditable(vehicle);
    await repo.replaceVehicleRules(vehicleId, rules, client);
    return toDetail(vehicle, client);
  });
}

/**
 * Draft → active, when the profile, photos and every field are ready.
 * @param {string} userId
 * @param {string} vehicleId
 */
export async function publishVehicle(userId, vehicleId) {
  return withTransaction(async (client) => {
    const { vehicle, dealership } = await loadOwnVehicle(userId, vehicleId, { lock: true }, client);
    if (vehicle.status !== VEHICLE_STATUSES.DRAFT) {
      throw conflict('This car is already published. Change its status instead.', 'NOT_A_DRAFT');
    }
    await assertReadyToGoLive(vehicle, dealership, client);
    return toDetail(await repo.setStatus(vehicleId, VEHICLE_STATUSES.ACTIVE, client), client);
  });
}

/**
 * Pause, activate, archive or unarchive (shared transition table). The row lock
 * serialises this with booking creation, which locks the same row.
 * @param {string} userId
 * @param {string} vehicleId
 * @param {string} to
 */
export async function changeVehicleStatus(userId, vehicleId, to) {
  return withTransaction(async (client) => {
    const { vehicle, dealership } = await loadOwnVehicle(userId, vehicleId, { lock: true }, client);
    if (vehicle.status === to) return toDetail(vehicle, client);
    if (!canDealerChangeVehicleStatus(vehicle.status, to)) {
      const message =
        vehicle.status === VEHICLE_STATUSES.DRAFT
          ? 'Publish this draft before changing its status.'
          : `A ${vehicle.status} car cannot be set to ${to}.`;
      throw conflict(message, 'INVALID_STATUS_CHANGE');
    }
    if (statusNeedsPublishChecks(to)) await assertReadyToGoLive(vehicle, dealership, client);
    if (statusNeedsNoOpenBookings(to)) {
      const open = await repo.countBookingsInStatuses(vehicleId, BLOCKING_BOOKING_STATUSES, client);
      if (open > 0) {
        throw conflict(
          'This car has pending, confirmed or active bookings. Finish or cancel them before archiving.',
          'VEHICLE_HAS_BOOKINGS',
        );
      }
    }
    return toDetail(await repo.setStatus(vehicleId, to, client), client);
  });
}

/**
 * Copies a car's fields, features and rules into a new draft (not photos or bookings).
 * @param {string} userId
 * @param {string} vehicleId
 */
export async function duplicateVehicle(userId, vehicleId) {
  return withTransaction(async (client) => {
    const { vehicle, dealership } = await loadOwnVehicle(userId, vehicleId, {}, client);
    const copy = await repo.insertVehicle(dealership.id, vehicle, VEHICLE_STATUSES.DRAFT, client);
    const featureIds = await repo.findVehicleFeatureIds(vehicle.id, client);
    await repo.replaceVehicleFeatures(copy.id, featureIds, client);
    await repo.replaceVehicleRules(
      copy.id,
      await repo.findVehicleRules(vehicle.id, client),
      client,
    );
    return toDetail(copy, client);
  });
}

/**
 * @param {string} userId
 * @param {{ status?: string, page: number, pageSize: number }} options
 */
export async function listMyFleet(userId, options) {
  const dealership = await getDealershipForOwner(userId);
  const [{ items, total }, utilisation] = await Promise.all([
    repo.listFleet(dealership.id, options),
    fleetUtilisation(dealership.id, monthRange(today())),
  ]);
  return {
    items: items.map(({ coverKey, ...item }) => ({
      ...item,
      coverUrl: imageUrl(coverKey),
      utilisationPct: utilisation.byVehicle.get(item.id) ?? null,
    })),
    page: options.page,
    pageSize: options.pageSize,
    total,
  };
}
