/**
 * SQL for dealerships and their default rules. Returns camelCase objects.
 */
import { query } from '../../db/pool.js';

const PROFILE_COLUMNS = `id, user_id, business_name, logo_url, address_line, area, city, phone,
  opening_hours, about, created_at, updated_at`;

const TERM_COLUMNS = {
  driverOption: 'default_driver_option',
  driverFeePerDay: 'default_driver_fee_per_day',
  weeklyDiscountPct: 'default_weekly_discount_pct',
  monthlyDiscountPct: 'default_monthly_discount_pct',
  depositAmount: 'default_deposit_amount',
  kmPerDay: 'default_km_per_day',
  extraKmFee: 'default_extra_km_fee',
  instantBook: 'default_instant_book',
};

const PROFILE_FIELDS = {
  businessName: 'business_name',
  addressLine: 'address_line',
  area: 'area',
  city: 'city',
  phone: 'phone',
  openingHours: 'opening_hours',
  about: 'about',
};

/**
 * @typedef {object} Dealership
 * @property {string} id
 * @property {string} userId
 * @property {string | null} businessName
 * @property {string | null} logoUrl
 * @property {string | null} addressLine
 * @property {string | null} area
 * @property {string | null} city
 * @property {string | null} phone
 * @property {string | null} openingHours
 * @property {string | null} about
 * @property {Date} createdAt
 * @property {Date} updatedAt
 */

/**
 * @typedef {object} DefaultRule
 * @property {string} ruleKey
 * @property {string | null} customText
 * @property {number | null} fineAmount
 */

/** @returns {Dealership} */
const toDealership = (row) => ({
  id: row.id,
  userId: row.user_id,
  businessName: row.business_name,
  logoUrl: row.logo_url,
  addressLine: row.address_line,
  area: row.area,
  city: row.city,
  phone: row.phone,
  openingHours: row.opening_hours,
  about: row.about,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const first = ({ rows }) => (rows[0] ? toDealership(rows[0]) : null);

/**
 * The empty dealership row a dealer gets at sign-up; onboarding fills it.
 * @param {string} userId
 * @param {import('pg').ClientBase} [client]
 * @returns {Promise<{ id: string, userId: string }>}
 */
export async function insertEmptyDealership(userId, client) {
  const { rows } = await query(
    `INSERT INTO dealerships (user_id) VALUES ($1) RETURNING id, user_id`,
    [userId],
    client,
  );
  return { id: rows[0].id, userId: rows[0].user_id };
}

/** @param {string} userId */
export async function findByOwner(userId, client) {
  return first(
    await query(`SELECT ${PROFILE_COLUMNS} FROM dealerships WHERE user_id = $1`, [userId], client),
  );
}

/** @param {string} id */
export async function findById(id, client) {
  return first(
    await query(`SELECT ${PROFILE_COLUMNS} FROM dealerships WHERE id = $1`, [id], client),
  );
}

/**
 * Writes every profile field (the form sends the whole profile).
 * @param {string} userId
 * @param {import('@autolink/shared').DealershipInput} input
 */
export async function updateProfile(userId, input, client) {
  const columns = Object.values(PROFILE_FIELDS);
  const values = Object.keys(PROFILE_FIELDS).map((key) => input[key] ?? null);
  const sets = columns.map((column, i) => `${column} = $${i + 2}`).join(', ');
  return first(
    await query(
      `UPDATE dealerships SET ${sets} WHERE user_id = $1 RETURNING ${PROFILE_COLUMNS}`,
      [userId, ...values],
      client,
    ),
  );
}

/**
 * @param {string} userId
 * @param {string} logoUrl
 * @returns {Promise<{ dealership: Dealership, previousLogoUrl: string | null } | null>}
 */
export async function updateLogo(userId, logoUrl, client) {
  const { rows } = await query(
    `WITH old AS (SELECT id, logo_url FROM dealerships WHERE user_id = $1 FOR UPDATE)
     UPDATE dealerships d SET logo_url = $2 FROM old WHERE d.id = old.id
     RETURNING d.*, old.logo_url AS previous`,
    [userId, logoUrl],
    client,
  );
  return rows[0] ? { dealership: toDealership(rows[0]), previousLogoUrl: rows[0].previous } : null;
}

/**
 * @param {string} dealershipId
 * @returns {Promise<Record<keyof typeof TERM_COLUMNS, any>>}
 */
export async function findDefaultTerms(dealershipId, client) {
  const columns = Object.entries(TERM_COLUMNS)
    .map(([key, column]) => `${column} AS "${key}"`)
    .join(', ');
  const { rows } = await query(
    `SELECT ${columns} FROM dealerships WHERE id = $1`,
    [dealershipId],
    client,
  );
  return rows[0] ?? null;
}

/**
 * @param {string} dealershipId
 * @param {Record<string, any>} terms missing keys are cleared
 */
export async function updateDefaultTerms(dealershipId, terms, client) {
  const keys = Object.keys(TERM_COLUMNS);
  const sets = keys.map((key, i) => `${TERM_COLUMNS[key]} = $${i + 2}`).join(', ');
  await query(
    `UPDATE dealerships SET ${sets} WHERE id = $1`,
    [dealershipId, ...keys.map((key) => terms[key] ?? null)],
    client,
  );
}

/**
 * @param {string} dealershipId
 * @returns {Promise<DefaultRule[]>}
 */
export async function findDefaultRules(dealershipId, client) {
  const { rows } = await query(
    `SELECT rule_key, custom_text, fine_amount FROM dealership_default_rules
     WHERE dealership_id = $1 ORDER BY created_at, id`,
    [dealershipId],
    client,
  );
  return rows.map((r) => ({
    ruleKey: r.rule_key,
    customText: r.custom_text,
    fineAmount: r.fine_amount,
  }));
}

/**
 * Replaces the default rules (call inside a transaction).
 * @param {string} dealershipId
 * @param {DefaultRule[]} rules
 */
export async function replaceDefaultRules(dealershipId, rules, client) {
  await query(
    `DELETE FROM dealership_default_rules WHERE dealership_id = $1`,
    [dealershipId],
    client,
  );
  if (rules.length === 0) return;
  // created_at grows with the list position so the rules read back in order.
  await query(
    `INSERT INTO dealership_default_rules (dealership_id, rule_key, custom_text, fine_amount, created_at)
     SELECT $1, r.rule_key, r.custom_text, r.fine_amount,
       clock_timestamp() + make_interval(secs => r.ord / 1000.0)
     FROM unnest($2::text[], $3::text[], $4::int[]) WITH ORDINALITY
       AS r(rule_key, custom_text, fine_amount, ord)`,
    [
      dealershipId,
      rules.map((r) => r.ruleKey),
      rules.map((r) => r.customText ?? null),
      rules.map((r) => r.fineAmount ?? null),
    ],
    client,
  );
}

/**
 * Trust numbers for the public profile (dealership_stats view).
 * @param {string} dealershipId
 */
export async function findStats(dealershipId, client) {
  const { rows } = await query(
    `SELECT member_since, trips_completed, response_rate_pct, avg_response_minutes,
       review_count, avg_rating
     FROM dealership_stats WHERE dealership_id = $1`,
    [dealershipId],
    client,
  );
  const r = rows[0];
  if (!r) return null;
  return {
    memberSince: r.member_since,
    tripsCompleted: r.trips_completed,
    responseRatePct: r.response_rate_pct,
    avgResponseMinutes: r.avg_response_minutes,
    reviewCount: r.review_count,
    avgRating: r.avg_rating === null ? null : Number(r.avg_rating),
  };
}
