/**
 * Users: accounts, profile, password and avatar rules.
 */
import { randomUUID } from 'node:crypto';

import { adminAccountSchema, ERROR_CODES, ROLES, USER_STATUS } from '@autolink/shared';

import { forbidden, notFound, unprocessable } from '../../lib/AppError.js';
import { detectImageType, toAvatarWebp } from '../../lib/images.js';
import { hashPassword, verifyPassword } from '../../lib/passwords.js';
import { replaceStoredFile } from '../../lib/storage.js';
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
 * Creates an admin account (npm run admin:create, SECURITY_AUDIT S1). The seed is the only
 * other way to make an admin, and it refuses production.
 * @param {{ fullName: string, email: string, password: string }} input
 * @throws {import("../../lib/AppError.js").AppError} 422 VALIDATION_ERROR, or 409 when the email is taken
 */
export async function createAdminAccount(input) {
  const parsed = adminAccountSchema.safeParse(input);
  if (!parsed.success) {
    throw unprocessable(
      'Check the admin details.',
      parsed.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    );
  }
  return registerUser({ ...parsed.data, role: ROLES.ADMIN });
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
  const user = await replaceStoredFile({
    key: `avatars/${userId}/${randomUUID()}.webp`,
    data: await toAvatarWebp(file.buffer),
    record: async (url) => {
      const updated = await repo.updateAvatar(userId, url);
      return updated && { value: updated.user, previousUrl: updated.previousAvatarUrl };
    },
  });
  if (!user) throw notFound('User not found.');
  return user;
}

/**
 * PATCH /admin/users/:id/status: suspends or reactivates an account. Any change
 * ends the user's sessions. Admin accounts (the caller's own included) are off limits.
 * @param {string} userId
 * @param {'active' | 'suspended'} status
 * @returns {Promise<User>}
 */
export async function setUserStatus(userId, status) {
  const user = await getUser(userId);
  if (user.role === ROLES.ADMIN) {
    throw forbidden('Admin accounts cannot be suspended here.', ERROR_CODES.ADMIN_ACCOUNT);
  }
  return (await repo.updateStatus(userId, status)) ?? user;
}
