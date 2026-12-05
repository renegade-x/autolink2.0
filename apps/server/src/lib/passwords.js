/**
 * Password hashing with bcrypt, cost 12 (CLAUDE.md 8).
 */
import bcrypt from 'bcrypt';

export const BCRYPT_COST = 12;

/** Compared against when the email is unknown, so both paths take the same time. */
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password-0', BCRYPT_COST);

/** @param {string} password */
export const hashPassword = (password) => bcrypt.hash(password, BCRYPT_COST);

/**
 * @param {string} password
 * @param {string | null | undefined} hash null when no such user: still spends the time
 */
export async function verifyPassword(password, hash) {
  const matches = await bcrypt.compare(password, hash ?? DUMMY_HASH);
  return Boolean(hash) && matches;
}
