/**
 * Users: accounts, profile, password and avatar rules.
 */
import { randomUUID } from 'node:crypto';

import { USER_STATUS } from '@autolink/shared';

import { notFound, unprocessable } from '../../lib/AppError.js';
import { detectImageType, toAvatarWebp } from '../../lib/images.js';
import { logger } from '../../lib/logger.js';
import { hashPassword, verifyPassword } from '../../lib/passwords.js';
import { getStorage } from '../../lib/storage.js';
import * as repo from './users.repository.js';

/** @typedef {import('./users.repository.js').User} User */

const fieldError = (path, message) => unprocessable(message, [{ path, message }]);

/**
 * @param {string} id
 * @returns {Promise<User>}
 */
export async function getUser(id) {
  const user = await repo.findUserById(id);
  if (!user) throw notFound('User not found.');
  return user;
}

/**
 * Decides whether a verified token still stands for a signed-in user.
 * Suspended users and tokens from before a password change or suspension do not.
 * @param {{ userId: string, tokenVersion: number }} claims
 * @returns {Promise<{ id: string, role: string, tokenVersion: number } | null>}
 */
export async function resolveSession({ userId, tokenVersion }) {
  const state = await repo.findSessionState(userId);
  if (!state || state.status !== USER_STATUS.ACTIVE || state.tokenVersion !== tokenVersion)
    return null;
  return { id: state.id, role: state.role, tokenVersion: state.tokenVersion };
}

/**
 * Creates an account. A duplicate email surfaces as 409 DUPLICATE from the unique index.
 * @param {{ email: string, password: string, fullName: string, phone?: string | null, role: string }} input
 * @param {import('pg').ClientBase} [client] to join a transaction
 */
export async function registerUser({ password, ...fields }, client) {
  return repo.insertUser({ ...fields, passwordHash: await hashPassword(password) }, client);
}

/**
 * Checks an email and password. Takes the same time whether or not the email exists.
 * @returns {Promise<(User & { tokenVersion: number }) | null>}
 */
export async function verifyCredentials(email, password) {
  const found = await repo.findCredentialsByEmail(email);
  const ok = await verifyPassword(password, found?.passwordHash);
  if (!ok) return null;
  const { passwordHash: _hash, ...user } = found;
  return user;
}

/**
 * @param {string} userId
 * @param {import('@autolink/shared').ProfileUpdateInput} input
 */
export async function updateProfile(userId, input) {
  const user = await repo.updateProfile(userId, input);
  if (!user) throw notFound('User not found.');
  return user;
}

/**
 * Changes the password (current one required) and ends every other session.
 * @param {string} userId
 * @param {import('@autolink/shared').PasswordChangeInput} input
 * @returns {Promise<{ user: User, tokenVersion: number }>}
 */
export async function changePassword(userId, { currentPassword, newPassword }) {
  const hash = await repo.findPasswordHash(userId);
  if (!hash) throw notFound('User not found.');
  if (!(await verifyPassword(currentPassword, hash))) {
    throw fieldError('currentPassword', 'Your current password is not correct.');
  }
  if (currentPassword === newPassword) {
    throw fieldError('newPassword', 'Choose a password different from your current one.');
  }
  return repo.updatePassword(userId, await hashPassword(newPassword));
}

/**
 * Replaces the avatar with a re-encoded square WebP; the old file is deleted.
 * @param {string} userId
 * @param {{ buffer: Buffer } | undefined} file from the upload middleware
 * @returns {Promise<User>}
 */
export async function changeAvatar(userId, file) {
  if (!file) throw fieldError('avatar', 'Choose an image to upload.');
  if (!(await detectImageType(file.buffer))) {
    throw fieldError('avatar', 'Use a JPG, PNG, WebP or AVIF image.');
  }
  const storage = getStorage();
  const key = `avatars/${userId}/${randomUUID()}.webp`;
  await storage.save(key, await toAvatarWebp(file.buffer));

  const updated = await repo.updateAvatar(userId, storage.url(key)).catch(async (error) => {
    await storage.remove(key);
    throw error;
  });
  if (!updated) {
    await storage.remove(key);
    throw notFound('User not found.');
  }
  await removeQuietly(storage, storage.keyFromUrl(updated.previousAvatarUrl));
  return updated.user;
}

/** A leftover old avatar wastes disk but breaks nothing: log instead of failing the request. */
async function removeQuietly(storage, key) {
  if (!key) return;
  try {
    await storage.remove(key);
  } catch (error) {
    logger.warn({ err: error, key }, 'Could not delete old avatar');
  }
}
