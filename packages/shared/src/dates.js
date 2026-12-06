/**
 * Business-date helpers. A business date is a 'YYYY-MM-DD' string meaning a whole
 * calendar day in Asia/Karachi. "Today" and deadlines never use the machine's zone.
 */
import { TZDate, tz } from '@date-fns/tz';
import {
  addDays,
  addHours,
  differenceInCalendarDays,
  format,
  isValid,
  parseISO,
  subHours,
} from 'date-fns';

import { APP_TIMEZONE, BOOKING_RULES } from './constants.js';

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATE_FORMAT = 'yyyy-MM-dd';
const inKarachi = tz(APP_TIMEZONE);

/**
 * True when the value is a real calendar date written as 'YYYY-MM-DD'.
 * @param {unknown} value
 * @returns {value is string}
 */
export function isIsoDate(value) {
  if (typeof value !== 'string' || !ISO_DATE_PATTERN.test(value)) return false;
  const parsed = parseISO(value);
  return isValid(parsed) && format(parsed, ISO_DATE_FORMAT) === value;
}

/** @param {string} date */
function parseBusinessDate(date) {
  if (!isIsoDate(date)) throw new RangeError(`Expected a YYYY-MM-DD date, got "${date}"`);
  return parseISO(date);
}

/**
 * Today's date in Asia/Karachi.
 * @param {Date} [now]
 * @returns {string} 'YYYY-MM-DD'
 */
export function todayInKarachi(now = new Date()) {
  return format(now, ISO_DATE_FORMAT, { in: inKarachi });
}

/**
 * The current calendar year in Asia/Karachi.
 * @param {Date} [now]
 */
export function currentYearInKarachi(now = new Date()) {
  return Number(format(now, 'yyyy', { in: inKarachi }));
}

/**
 * Number of days in an inclusive range: 10th to 12th is 3 days.
 * @param {string} from
 * @param {string} to
 */
export function daysInclusive(from, to) {
  return differenceInCalendarDays(parseBusinessDate(to), parseBusinessDate(from)) + 1;
}

/**
 * Adds whole days to a business date.
 * @param {string} date
 * @param {number} amount may be negative
 * @returns {string}
 */
export function addDaysToDate(date, amount) {
  return format(addDays(parseBusinessDate(date), amount), ISO_DATE_FORMAT);
}

/**
 * Whether two inclusive date ranges share at least one day. Matches PostgreSQL
 * daterange(start, end, '[]') && semantics, so same-day handover counts as overlap.
 * @param {{ from: string, to: string }} a
 * @param {{ from: string, to: string }} b
 */
export function rangesOverlapInclusive(a, b) {
  return a.from <= b.to && b.from <= a.to;
}

/**
 * Midnight at the start of a business date in Asia/Karachi, as an instant.
 * @param {string} date
 * @returns {Date}
 */
export function startOfBusinessDay(date) {
  parseBusinessDate(date);
  const [year, month, day] = date.split('-').map(Number);
  return new Date(new TZDate(year, month - 1, day, 0, 0, 0, APP_TIMEZONE).getTime());
}

/**
 * Last instant a customer may cancel for free: 24 hours before 00:00 Karachi on
 * the pickup date (PRD 5.8).
 * @param {string} startDate pickup date
 * @returns {Date}
 */
export function cancellationDeadline(startDate) {
  return subHours(startOfBusinessDay(startDate), BOOKING_RULES.CANCELLATION_NOTICE_HOURS);
}

/**
 * Whether the free-cancellation window is still open.
 * @param {string} startDate
 * @param {Date} [now]
 */
export function isCancellationOpen(startDate, now = new Date()) {
  return now.getTime() < cancellationDeadline(startDate).getTime();
}

/**
 * When an unanswered request expires: 24 hours after it was made (PRD 5.8).
 * @param {string | Date} createdAt
 * @returns {Date}
 */
export function requestExpiresAt(createdAt) {
  return addHours(new Date(createdAt), BOOKING_RULES.REQUEST_EXPIRY_HOURS);
}

/**
 * Whether the dealer can still answer the request.
 * @param {string | Date} createdAt
 * @param {Date} [now]
 */
export function isRequestOpen(createdAt, now = new Date()) {
  return now.getTime() < requestExpiresAt(createdAt).getTime();
}

/**
 * Whether the car can be handed over: from 00:00 Karachi on the pickup date (PRD 5.8).
 * @param {string} startDate
 * @param {Date} [now]
 */
export function isPickupDayReached(startDate, now = new Date()) {
  return todayInKarachi(now) >= startDate;
}
