/**
 * Dealer dashboard maths (PRD 5.11): calendar months, utilisation and
 * month-on-month change. Dates are business dates ('YYYY-MM-DD').
 */
import { addMonths, endOfMonth, format, parseISO, startOfMonth } from 'date-fns';

import { addDaysToDate, daysInclusive, isIsoDate } from './dates.js';

const ISO_DATE_FORMAT = 'yyyy-MM-dd';

/** @param {string} date */
function parse(date) {
  if (!isIsoDate(date)) throw new RangeError(`Expected a YYYY-MM-DD date, got "${date}"`);
  return parseISO(date);
}

/**
 * The calendar month holding `date`, shifted by `offset` months.
 * @param {string} date
 * @param {number} [offset] -1 for the month before
 * @returns {{ from: string, to: string }} first and last day, inclusive
 */
export function monthRange(date, offset = 0) {
  const month = addMonths(startOfMonth(parse(date)), offset);
  return {
    from: format(month, ISO_DATE_FORMAT),
    to: format(endOfMonth(month), ISO_DATE_FORMAT),
  };
}

/**
 * Every month touched by [from, to], as 'YYYY-MM', oldest first.
 * @param {string} from
 * @param {string} to
 * @returns {string[]}
 */
export function monthsBetween(from, to) {
  const months = [];
  for (let cursor = monthRange(from).from; cursor <= to; cursor = monthRange(cursor, 1).from) {
    months.push(cursor.slice(0, 7));
  }
  return months;
}

/**
 * Days two inclusive ranges share (0 when they do not touch).
 * @param {{ from: string, to: string }} a
 * @param {{ from: string, to: string }} b
 */
export function sharedDays(a, b) {
  const from = a.from > b.from ? a.from : b.from;
  const to = a.to < b.to ? a.to : b.to;
  return from > to ? 0 : daysInclusive(from, to);
}

/**
 * Every date in [from, to], oldest first.
 * @param {string} from
 * @param {string} to
 * @returns {string[]}
 */
export function datesBetween(from, to) {
  const dates = [];
  for (let day = from; day <= to; day = addDaysToDate(day, 1)) dates.push(day);
  return dates;
}

/**
 * Utilisation (PRD glossary): booked car-days / available car-days, as a whole
 * percentage. Null when no car-day was available.
 * @param {number} bookedDays
 * @param {number} availableDays
 * @returns {number | null}
 */
export function utilisationPct(bookedDays, availableDays) {
  if (availableDays <= 0) return null;
  return Math.min(100, Math.round((100 * bookedDays) / availableDays));
}

/**
 * Whole-percent change from `previous` to `current`. Null when there is nothing
 * to compare with (previous is 0).
 * @param {number} current
 * @param {number} previous
 * @returns {number | null}
 */
export function percentChange(current, previous) {
  if (previous === 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}
