/**
 * Building blocks for the shared zod schemas. Messages are shown to users as
 * written, so they say what to do.
 */
import { z } from 'zod';

import { LIMITS, PAGINATION } from '../constants.js';
import { daysInclusive, isIsoDate, todayInKarachi } from '../dates.js';
import { formatPKR } from '../format.js';

export const uuidSchema = z.uuid('Invalid id.');

export const isoDateSchema = z.iso.date('Enter a date as YYYY-MM-DD.');

/**
 * Params schema for routes like /vehicles/:id or /vehicles/:id/images/:imageId.
 * @param {...string} keys
 */
export function uuidParams(...keys) {
  return z.object(Object.fromEntries(keys.map((key) => [key, uuidSchema])));
}

/**
 * Required, trimmed text with length limits.
 * @param {string} label shown in messages, e.g. "Business name"
 * @param {{ min: number, max: number }} limits
 */
export function requiredText(label, { min, max }) {
  return z
    .string(`Enter ${label.toLowerCase()}.`)
    .trim()
    .min(
      min,
      min === 1 ? `Enter ${label.toLowerCase()}.` : `${label} must be at least ${min} characters.`,
    )
    .max(max, `${label} must be at most ${max} characters.`);
}

/**
 * Optional trimmed text; an empty string becomes null (clears the value).
 * @param {string} label
 * @param {number} max
 */
export function optionalText(label, max) {
  return z
    .string()
    .trim()
    .max(max, `${label} must be at most ${max} characters.`)
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional();
}

/**
 * Whole number in a range (JSON bodies).
 * @param {string} label
 * @param {{ min: number, max: number }} limits
 * @param {{ money?: boolean, unit?: string }} [options] money formats limits as PKR
 */
export function intInRange(label, { min, max }, { money = false, unit = '' } = {}) {
  const show = (n) => (money ? formatPKR(n) : `${n.toLocaleString('en-PK')}${unit}`);
  return z
    .number(`Enter ${label.toLowerCase()}.`)
    .int(`${label} must be a whole number.`)
    .min(min, `${label} must be at least ${show(min)}.`)
    .max(max, `${label} must be at most ${show(max)}.`);
}

/** Treat '' (an empty query value or form field) as "not given". */
const emptyToUndefined = (value) => (value === '' ? undefined : value);

/**
 * Optional query-string value: '' counts as missing.
 * @template {z.ZodType} T
 * @param {T} schema
 */
export function optionalQuery(schema) {
  return z.preprocess(emptyToUndefined, schema.optional());
}

/**
 * Optional whole number from a query string.
 * @param {string} label
 * @param {{ min: number, max: number }} limits
 */
export function queryInt(label, limits) {
  return optionalQuery(
    z.coerce.number(`${label} must be a number.`).pipe(intInRange(label, limits)),
  );
}

/**
 * List from a query string: accepts ?a=x&a=y and ?a=x,y. Duplicates are removed.
 * @template {z.ZodType} T
 * @param {T} itemSchema
 * @param {number} max
 * @param {string} label
 */
export function queryList(itemSchema, max, label) {
  const toList = (value) => {
    if (value === undefined || value === '') return undefined;
    const parts = (Array.isArray(value) ? value : [value]).flatMap((v) => String(v).split(','));
    const cleaned = parts.map((part) => part.trim()).filter(Boolean);
    return [...new Set(cleaned)];
  };
  return z.preprocess(
    toList,
    z.array(itemSchema).max(max, `Pick at most ${max} ${label}.`).optional(),
  );
}

/** page and pageSize from a query string, with defaults. */
export const paginationQuerySchema = z.object({
  page: z.preprocess(
    emptyToUndefined,
    z.coerce
      .number('Page must be a number.')
      .int('Page must be a whole number.')
      .min(1, 'Page must be 1 or more.')
      .default(1),
  ),
  pageSize: z.preprocess(
    emptyToUndefined,
    z.coerce
      .number('Page size must be a number.')
      .int('Page size must be a whole number.')
      .min(1, 'Page size must be 1 or more.')
      .max(PAGINATION.MAX_PAGE_SIZE, `Page size must be at most ${PAGINATION.MAX_PAGE_SIZE}.`)
      .default(PAGINATION.DEFAULT_PAGE_SIZE),
  ),
});

/**
 * Adds date-range rules to an object schema (as a superRefine).
 * Skips silently when either date is missing; pair with required fields if needed.
 * @param {object} options
 * @param {string} [options.fromKey]
 * @param {string} [options.toKey]
 * @param {number} options.maxDays inclusive length limit
 * @param {boolean} [options.notBeforeToday] start must be today or later (Asia/Karachi)
 * @param {[string, string]} [options.labels] how the two dates are named in messages
 */
export function dateRangeRefinement({
  fromKey = 'from',
  toKey = 'to',
  maxDays,
  notBeforeToday = false,
  labels = ['start date', 'end date'],
}) {
  const [fromLabel, toLabel] = labels;
  return (value, ctx) => {
    const from = value[fromKey];
    const to = value[toKey];
    // Missing or malformed dates are reported by the field schemas themselves.
    if (!isIsoDate(from) || !isIsoDate(to)) return;
    if (notBeforeToday && from < todayInKarachi()) {
      ctx.addIssue({
        code: 'custom',
        path: [fromKey],
        message: `Pick a ${fromLabel} from today onwards.`,
      });
    }
    if (to < from) {
      ctx.addIssue({
        code: 'custom',
        path: [toKey],
        message: `The ${toLabel} must be on or after the ${fromLabel}.`,
      });
      return;
    }
    if (daysInclusive(from, to) > maxDays) {
      ctx.addIssue({ code: 'custom', path: [toKey], message: `Pick at most ${maxDays} days.` });
    }
  };
}

/**
 * Optional from/to query pair: both or neither.
 * @param {string} fromKey
 * @param {string} toKey
 */
export function bothOrNeitherRefinement(fromKey = 'from', toKey = 'to') {
  return (value, ctx) => {
    if (Boolean(value[fromKey]) !== Boolean(value[toKey])) {
      const missing = value[fromKey] ? toKey : fromKey;
      ctx.addIssue({ code: 'custom', path: [missing], message: 'Pick both dates or neither.' });
    }
  };
}

/** Reason for declining or cancelling. */
export const reasonSchema = requiredText('A reason', LIMITS.REASON);
