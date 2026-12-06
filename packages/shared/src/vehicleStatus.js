/**
 * Listing status changes a dealer may make (PRD 5.3; archive made reversible by the
 * user on 2026-12-06). Draft → active only goes through publish; `removed` is admin-only.
 */
import { VEHICLE_STATUSES } from './constants.js';

const { DRAFT, ACTIVE, PAUSED, ARCHIVED } = VEHICLE_STATUSES;

/** from → statuses a dealer can move the car to with PATCH /dealer/vehicles/:id/status */
export const DEALER_VEHICLE_TRANSITIONS = Object.freeze({
  [DRAFT]: Object.freeze([]),
  [ACTIVE]: Object.freeze([PAUSED, ARCHIVED]),
  [PAUSED]: Object.freeze([ACTIVE, ARCHIVED]),
  [ARCHIVED]: Object.freeze([ACTIVE, PAUSED]),
});

/**
 * @param {string} from current status
 * @param {string} to wanted status
 * @returns {boolean}
 */
export function canDealerChangeVehicleStatus(from, to) {
  return DEALER_VEHICLE_TRANSITIONS[from]?.includes(to) ?? false;
}

/**
 * Going live needs the same checks as publishing (complete profile, photos, every field).
 * @param {string} to
 */
export const statusNeedsPublishChecks = (to) => to === ACTIVE;

/**
 * Archiving waits until no booking is pending, confirmed or active.
 * @param {string} to
 */
export const statusNeedsNoOpenBookings = (to) => to === ARCHIVED;

/**
 * Archived cars are read-only: unarchive (pause or activate) before editing.
 * Removed cars belong to the admin.
 * @param {string} status
 */
export const isVehicleEditable = (status) =>
  status !== ARCHIVED && status !== VEHICLE_STATUSES.REMOVED;
