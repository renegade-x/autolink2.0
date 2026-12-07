/**
 * SQL for the users table. Returns camelCase objects; the password hash is only
 * returned by findCredentialsByEmail / findPasswordHash.
 */
import { query } from '../../db/pool.js';

const PUBLIC_COLUMNS = `id, email, full_name, phone, avatar_url, role, status, created_at`;

/**
 * @typedef {object} User
 * @property {string} id
 * @property {string} email
 * @property {string} fullName
 * @property {string | null} phone
 * @property {string | null} avatarUrl
 * @property {'customer' | 'dealer' | 'admin'} role
 * @property {'active' | 'suspended'} status
 * @property {Date} createdAt
 */

/** @returns {User} */
const toUser = (row) => ({
  id: row.id,
  email: row.email,
  fullName: row.full_name,
  phone: row.phone,
  avatarUrl: row.avatar_url,
  role: row.role,
  status: row.status,
  createdAt: row.created_at,
});

const firstUser = ({ rows }) => (rows[0] ? toUser(rows[0]) : null);

/** @param {string} id */
export async function findUserById(id, client) {
  return firstUser(await query(`SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = $1`, [id], client));
}

/**
 * Everything a session check needs, by primary key (ARCHITECTURE 6.4).
 * @param {string} id
 * @returns {Promise<{ id: string, role: string, status: string, tokenVersion: number } | null>}
 */
export async function findSessionState(id, client) {
  const { rows } = await query(
    `SELECT id, role, status, token_version FROM users WHERE id = $1`,
    [id],
    client,
  );
  const row = rows[0];
  return row
    ? { id: row.id, role: row.role, status: row.status, tokenVersion: row.token_version }
    : null;
}

/**
 * @param {string} email compared case-insensitively (citext)
 * @returns {Promise<(User & { passwordHash: string, tokenVersion: number }) | null>}
 */
export async function findCredentialsByEmail(email, client) {
  const { rows } = await query(
    `SELECT ${PUBLIC_COLUMNS}, password_hash, token_version FROM users WHERE email = $1`,
    [email],
    client,
  );
  const row = rows[0];
  return row
    ? { ...toUser(row), passwordHash: row.password_hash, tokenVersion: row.token_version }
    : null;
}

/** @param {string} id @returns {Promise<string | null>} */
export async function findPasswordHash(id, client) {
  const { rows } = await query(`SELECT password_hash FROM users WHERE id = $1`, [id], client);
  return rows[0]?.password_hash ?? null;
}

/**
 * @param {{ email: string, passwordHash: string, fullName: string, phone?: string | null, role: string }} input
 * @returns {Promise<User & { tokenVersion: number }>}
 */
export async function insertUser({ email, passwordHash, fullName, phone, role }, client) {
  const { rows } = await query(
    `INSERT INTO users (email, password_hash, full_name, phone, role)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING ${PUBLIC_COLUMNS}, token_version`,
    [email, passwordHash, fullName, phone ?? null, role],
    client,
  );
  return { ...toUser(rows[0]), tokenVersion: rows[0].token_version };
}

/**
 * Updates name and phone. `phone: undefined` keeps the current phone; null clears it.
 * @param {string} id
 * @param {{ fullName: string, phone?: string | null }} input
 */
export async function updateProfile(id, { fullName, phone }, client) {
  return firstUser(
    await query(
      `UPDATE users
       SET full_name = $2, phone = CASE WHEN $3 THEN $4 ELSE phone END
       WHERE id = $1
       RETURNING ${PUBLIC_COLUMNS}`,
      [id, fullName, phone !== undefined, phone ?? null],
      client,
    ),
  );
}

/**
 * Sets a new hash and bumps token_version, which ends every existing session.
 * @param {string} id
 * @param {string} passwordHash
 * @returns {Promise<{ user: User, tokenVersion: number }>}
 */
export async function updatePassword(id, passwordHash, client) {
  const { rows } = await query(
    `UPDATE users SET password_hash = $2, token_version = token_version + 1
     WHERE id = $1
     RETURNING ${PUBLIC_COLUMNS}, token_version`,
    [id, passwordHash],
    client,
  );
  return { user: toUser(rows[0]), tokenVersion: rows[0].token_version };
}

/**
 * Sets the avatar and returns the user plus the URL it replaced.
 * @param {string} id
 * @param {string} avatarUrl
 */
export async function updateAvatar(id, avatarUrl, client) {
  const { rows } = await query(
    `UPDATE users u SET avatar_url = $2
     FROM (SELECT avatar_url FROM users WHERE id = $1 FOR UPDATE) previous
     WHERE u.id = $1
     RETURNING u.id, u.email, u.full_name, u.phone, u.avatar_url, u.role, u.status, u.created_at,
               previous.avatar_url AS previous_avatar_url`,
    [id, avatarUrl],
    client,
  );
  return rows[0] ? { user: toUser(rows[0]), previousAvatarUrl: rows[0].previous_avatar_url } : null;
}

/**
 * Changes the account status and bumps token_version, which ends every session.
 * Returns null when the status was already the one asked for (nothing changed).
 * @param {string} id
 * @param {'active' | 'suspended'} status
 * @returns {Promise<User | null>}
 */
export async function updateStatus(id, status, client) {
  return firstUser(
    await query(
      `UPDATE users SET status = $2, token_version = token_version + 1
       WHERE id = $1 AND status <> $2
       RETURNING ${PUBLIC_COLUMNS}`,
      [id, status],
      client,
    ),
  );
}
