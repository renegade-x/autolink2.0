import { insertEmptyDealership } from './dealerships.repository.js';

/**
 * Every dealer owns exactly one dealership (PRD 5.2). Created empty at sign-up,
 * in the same transaction as the user.
 * @param {string} userId
 * @param {import('pg').ClientBase} client the sign-up transaction
 */
export function createDealershipForOwner(userId, client) {
  return insertEmptyDealership(userId, client);
}
