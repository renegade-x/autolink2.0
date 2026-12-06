/**
 * Dealerships: one per dealer (PRD 5.2), its profile, logo, and the default terms
 * and rules copied into new cars (PRD 5.11).
 */
import { randomUUID } from 'node:crypto';

import { dealershipSchema } from '@autolink/shared';

import { withTransaction } from '../../db/tx.js';
import { notFound, unprocessable } from '../../lib/AppError.js';
import { detectImageType, toLogoWebp } from '../../lib/images.js';
import { replaceStoredFile } from '../../lib/storage.js';
import * as repo from './dealerships.repository.js';

/** @typedef {import('./dealerships.repository.js').Dealership} Dealership */
/** @typedef {import('./dealerships.repository.js').DefaultRule} DefaultRule */

const fieldError = (path, message) => unprocessable(message, [{ path, message }]);

/**
 * Profile fields still missing or invalid. Complete = passes the shared profile schema.
 * @param {Dealership} dealership
 * @returns {string[]} field names, empty when complete
 */
export function missingProfileFields(dealership) {
  const result = dealershipSchema.safeParse(dealership);
  return result.success ? [] : [...new Set(result.error.issues.map((i) => String(i.path[0])))];
}

/** @param {Dealership} dealership */
const withCompleteness = (dealership) => ({
  ...dealership,
  isComplete: missingProfileFields(dealership).length === 0,
});

/** Every dealer has one; a missing row means the account is not a dealer's. */
async function requireOwnDealership(userId, client) {
  const dealership = await repo.findByOwner(userId, client);
  if (!dealership) throw notFound('Dealership not found.');
  return dealership;
}

/**
 * @param {string} dealershipId
 * @returns {Promise<{ terms: Record<string, any>, rules: DefaultRule[] }>}
 */
export async function getDefaults(dealershipId, client) {
  // Sequential: a transaction client runs one query at a time.
  const terms = await repo.findDefaultTerms(dealershipId, client);
  const rules = await repo.findDefaultRules(dealershipId, client);
  return { terms: terms ?? {}, rules };
}

/**
 * The signed-in dealer's dealership with completeness and defaults.
 * @param {string} userId
 */
export async function getMyDealership(userId) {
  const dealership = await requireOwnDealership(userId);
  return { ...withCompleteness(dealership), defaults: await getDefaults(dealership.id) };
}

/**
 * Saves the whole profile (onboarding and the profile page use the same form).
 * @param {string} userId
 * @param {import('@autolink/shared').DealershipInput} input
 */
export async function updateMyDealership(userId, input) {
  const dealership = await repo.updateProfile(userId, input);
  if (!dealership) throw notFound('Dealership not found.');
  return { ...withCompleteness(dealership), defaults: await getDefaults(dealership.id) };
}

/**
 * Replaces the logo with a re-encoded square WebP; the old file is deleted.
 * @param {string} userId
 * @param {{ buffer: Buffer } | undefined} file
 */
export async function changeMyLogo(userId, file) {
  if (!file) throw fieldError('logo', 'Choose an image to upload.');
  if (!(await detectImageType(file.buffer))) {
    throw fieldError('logo', 'Use a JPG, PNG, WebP or AVIF image.');
  }
  const { id } = await requireOwnDealership(userId);
  const dealership = await replaceStoredFile({
    key: `logos/${id}/${randomUUID()}.webp`,
    data: await toLogoWebp(file.buffer),
    record: async (url) => {
      const updated = await repo.updateLogo(userId, url);
      return updated && { value: updated.dealership, previousUrl: updated.previousLogoUrl };
    },
  });
  if (!dealership) throw notFound('Dealership not found.');
  return { ...withCompleteness(dealership), defaults: await getDefaults(dealership.id) };
}

/**
 * Replaces the default terms and rules in one transaction.
 * @param {string} userId
 * @param {import('@autolink/shared').DealershipDefaultsInput} input
 */
export async function updateMyDefaults(userId, { terms, rules }) {
  return withTransaction(async (client) => {
    const dealership = await requireOwnDealership(userId, client);
    await repo.updateDefaultTerms(dealership.id, terms, client);
    await repo.replaceDefaultRules(dealership.id, rules, client);
    return getDefaults(dealership.id, client);
  });
}

/**
 * What the vehicles module needs about the signed-in dealer's dealership.
 * @param {string} userId
 * @param {import('pg').ClientBase} [client]
 * @returns {Promise<{ id: string, city: string | null, area: string | null, missing: string[] }>}
 */
export async function getDealershipForOwner(userId, client) {
  const dealership = await requireOwnDealership(userId, client);
  return {
    id: dealership.id,
    city: dealership.city,
    area: dealership.area,
    missing: missingProfileFields(dealership),
  };
}

/**
 * Public profile with trust stats. Dealerships still onboarding are not public.
 * @param {string} id
 */
export async function getPublicDealership(id) {
  const dealership = await repo.findById(id);
  if (!dealership || missingProfileFields(dealership).length > 0) {
    throw notFound('Dealership not found.');
  }
  const { userId: _owner, ...profile } = dealership;
  return { ...profile, stats: await repo.findStats(id) };
}

/**
 * Every dealer owns exactly one dealership. Created empty at sign-up, in the same
 * transaction as the user.
 * @param {string} userId
 * @param {import('pg').ClientBase} client the sign-up transaction
 */
export function createDealershipForOwner(userId, client) {
  return repo.insertEmptyDealership(userId, client);
}
