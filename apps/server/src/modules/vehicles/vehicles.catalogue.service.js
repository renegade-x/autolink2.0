/**
 * The public catalogue (PRD 5.5-5.7): search, car detail, booked days, similar
 * cars and quotes. Only live cars are visible; every price comes from shared quote().
 */
import {
  DRIVER_OPTIONS,
  isDriverChoiceAllowed,
  LIMITS,
  quote,
  RENTAL_KINDS,
  VEHICLE_STATUSES,
} from '@autolink/shared';

import { notFound, unprocessable } from '../../lib/AppError.js';
import { getStorage } from '../../lib/storage.js';
import { getPublicDealership } from '../dealerships/index.js';
import * as imageRepo from './vehicleImages.repository.js';
import * as catalogue from './vehicles.catalogue.repository.js';
import { toImageView } from './vehicles.detail.js';
import * as repo from './vehicles.repository.js';

/** @typedef {import('./vehicles.catalogue.repository.js').VehicleCard} VehicleCard */

const CAR_NOT_FOUND = 'This car is not available. It may have been removed.';

/**
 * The rental kind a price is shown for: the customer's choice, or with a driver
 * when the car only comes with one.
 * @param {string} driverOption
 * @param {'self' | 'driver' | undefined} driver
 */
export function priceWithDriver(driverOption, driver) {
  return driver === RENTAL_KINDS.WITH_DRIVER || driverOption === DRIVER_OPTIONS.DRIVER;
}

/** @param {VehicleCard['coverKeys']} keys */
function coverView(keys, size) {
  if (!keys) return null;
  const storage = getStorage();
  return {
    ...size,
    urls: {
      400: storage.url(keys[400]),
      800: storage.url(keys[800]),
      1600: storage.url(keys[1600]),
    },
  };
}

/**
 * A car as search cards show it, with the trip quote when dates are given.
 * @param {VehicleCard} card
 * @param {{ from?: string, to?: string, driver?: 'self' | 'driver' }} [trip]
 */
function toCardView(card, trip = {}) {
  const { coverKeys, coverSize, dealershipId: _d, status: _s, updatedAt: _u, ...car } = card;
  const withDriver = priceWithDriver(card.driverOption, trip.driver);
  return {
    ...car,
    cover: coverView(coverKeys, coverSize),
    quote:
      trip.from && trip.to
        ? quote({ vehicle: card, from: trip.from, to: trip.to, withDriver })
        : null,
  };
}

/**
 * GET /vehicles: one page of live cars.
 * @param {import('./vehicles.catalogue.repository.js').SearchFilters} filters (validated)
 */
export async function searchVehicles(filters) {
  const { total, items } = await catalogue.searchVehicles(filters);
  return {
    items: items.map((card) => toCardView(card, filters)),
    page: filters.page,
    pageSize: filters.pageSize,
    total,
  };
}

/** @param {string} id @returns {Promise<VehicleCard>} */
async function loadLiveVehicle(id) {
  const card = await catalogue.findLiveVehicle(id);
  if (!card) throw notFound(CAR_NOT_FOUND);
  return card;
}

/**
 * GET /vehicles/:id: everything the car page shows.
 * @param {string} id
 */
export async function getVehicleDetail(id) {
  const card = await loadLiveVehicle(id);
  const [features, rules, images, ratingBreakdown, dealership] = await Promise.all([
    catalogue.findVehicleFeatures(id),
    repo.findVehicleRules(id),
    imageRepo.listImages(id),
    catalogue.findRatingBreakdown(id),
    getPublicDealership(card.dealershipId),
  ]);
  const { cover: _cover, quote: _quote, dealership: _short, ...car } = toCardView(card);
  return {
    ...car,
    features,
    rules,
    images: images.map(toImageView),
    ratingBreakdown,
    dealership,
  };
}

/**
 * Live cars as search cards, in the order of `ids`; cars that are not live are left out.
 * @param {string[]} ids
 */
export async function getVehicleCards(ids) {
  const byId = new Map((await catalogue.findLiveVehiclesByIds(ids)).map((card) => [card.id, card]));
  return ids.filter((id) => byId.has(id)).map((id) => toCardView(byId.get(id)));
}

/**
 * GET /dealerships/:id/vehicles: the dealership's live fleet as cards.
 * @param {string} dealershipId
 */
export async function listDealershipVehicles(dealershipId) {
  await getPublicDealership(dealershipId);
  const cards = await catalogue.findLiveVehiclesByDealership(dealershipId);
  return { items: cards.map((card) => toCardView(card)) };
}

/**
 * GET /vehicles/compare: the picked cars side by side, in the order given, with
 * their features and rules. Cars no longer listed come back in `missing`, so a
 * shared link still opens.
 * @param {string[]} ids 2-3 distinct ids (validated)
 */
export async function compareVehicles(ids) {
  const cards = await getVehicleCards(ids);
  const vehicles = await Promise.all(
    cards.map(async (card) => {
      const [features, rules] = await Promise.all([
        catalogue.findVehicleFeatures(card.id),
        repo.findVehicleRules(card.id),
      ]);
      const { quote: _quote, ...car } = card;
      return { ...car, features, rules };
    }),
  );
  const found = new Set(cards.map((card) => card.id));
  return { vehicles, missing: ids.filter((id) => !found.has(id)) };
}

/**
 * GET /vehicles/:id/availability: days that cannot be booked in the window.
 * @param {string} id
 * @param {{ from: string, to: string }} window (validated, at most 120 days)
 */
export async function getVehicleAvailability(id, { from, to }) {
  await loadLiveVehicle(id);
  return { from, to, unavailable: await catalogue.findUnavailableRanges(id, from, to) };
}

/** GET /vehicles/:id/similar @param {string} id */
export async function getSimilarVehicles(id) {
  const card = await loadLiveVehicle(id);
  const similar = await catalogue.findSimilarVehicles(card, LIMITS.SIMILAR_VEHICLES_MAX);
  return { items: similar.map((item) => toCardView(item)) };
}

/**
 * POST /quotes: the price breakdown and whether the dates are free.
 * @param {{ vehicleId: string, from: string, to: string, withDriver: boolean }} input (validated)
 */
export async function quoteTrip({ vehicleId, from, to, withDriver }) {
  const card = await loadLiveVehicle(vehicleId);
  assertDriverChoice(card, withDriver);
  return {
    quote: quote({ vehicle: card, from, to, withDriver }),
    available: await catalogue.isVehicleFree(vehicleId, from, to),
  };
}

/**
 * 422 at `withDriver` when the car is not offered that way (self-drive only or
 * driver only).
 * @param {{ driverOption: string }} vehicle
 * @param {boolean} withDriver
 */
export function assertDriverChoice(vehicle, withDriver) {
  if (isDriverChoiceAllowed(vehicle.driverOption, withDriver)) return;
  throw unprocessable('Please check the highlighted fields.', [
    {
      path: 'withDriver',
      message: withDriver
        ? 'This car is not offered with a driver.'
        : 'This car only comes with a driver.',
    },
  ]);
}

/**
 * For booking creation: the car row locked FOR UPDATE inside the caller's
 * transaction, so bookings and blackouts for one car run one at a time (ARCH 7.2).
 * @param {string} id
 * @param {import('pg').ClientBase} client
 * @returns {Promise<import('./vehicles.repository.js').Vehicle | null>}
 */
export function lockVehicle(id, client) {
  return repo.findVehicle(id, { lock: true }, client);
}

/**
 * Whether no holding booking or blackout touches [from, to].
 * @param {string} id
 * @param {string} from
 * @param {string} to
 * @param {import('pg').ClientBase} [client]
 */
export function isVehicleFree(id, from, to, client) {
  return catalogue.isVehicleFree(id, from, to, client);
}

/**
 * Marks a car removed (admin). The caller holds the row lock and runs the
 * transaction; removed cars leave search and become read-only for the dealer.
 * @param {string} id
 * @param {import('pg').ClientBase} client
 */
export function markVehicleRemoved(id, client) {
  return repo.setStatus(id, VEHICLE_STATUSES.REMOVED, client);
}
