/**
 * Sign-up, login and the current user (PRD 5.1).
 */
import { ROLES, USER_STATUS } from '@autolink/shared';

import { withTransaction } from '../../db/tx.js';
import { AppError, unauthorized } from '../../lib/AppError.js';
import { createDealershipForOwner } from '../dealerships/index.js';
import { getUser, registerUser, verifyCredentials } from '../users/index.js';

/**
 * Creates the account; a dealer also gets their (empty) dealership.
 * @param {import('@autolink/shared').SignupInput} input
 */
export function signup(input) {
  return withTransaction(async (client) => {
    const user = await registerUser(input, client);
    if (user.role === ROLES.DEALER) await createDealershipForOwner(user.id, client);
    return user;
  });
}

/**
 * Wrong email and wrong password get the same 401, so login cannot be used to
 * discover accounts. Suspension is only revealed once the password is right.
 * @param {{ email: string, password: string }} input
 */
export async function login({ email, password }) {
  const user = await verifyCredentials(email, password);
  if (!user) throw unauthorized('Email or password is incorrect.', 'INVALID_CREDENTIALS');
  if (user.status !== USER_STATUS.ACTIVE) {
    throw new AppError(
      403,
      'ACCOUNT_SUSPENDED',
      'This account has been suspended. Contact AutoLink support for help.',
    );
  }
  return user;
}

/**
 * The signed-in user's profile, or null for guests.
 * @param {{ id: string } | null} sessionUser
 */
export async function getCurrentUser(sessionUser) {
  return sessionUser ? getUser(sessionUser.id) : null;
}
