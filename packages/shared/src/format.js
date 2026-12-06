/**
 * Display formatters. All money is whole PKR; all dates show in Asia/Karachi.
 */
import { tz } from '@date-fns/tz';
import { format, parseISO } from 'date-fns';

import { APP_TIMEZONE } from './constants.js';
import { isIsoDate } from './dates.js';

const pkrNumber = new Intl.NumberFormat('en-PK', { maximumFractionDigits: 0 });
const inKarachi = tz(APP_TIMEZONE);

/**
 * Formats whole rupees: 13300 → "Rs 13,300", -500 → "-Rs 500".
 * @param {number} amount integer PKR
 * @returns {string}
 */
export function formatPKR(amount) {
  if (!Number.isInteger(amount)) {
    throw new TypeError(`formatPKR expects whole rupees, got ${amount}`);
  }
  const sign = amount < 0 ? '-' : '';
  return `${sign}Rs ${pkrNumber.format(Math.abs(amount))}`;
}

/**
 * A business date ('YYYY-MM-DD') is a calendar day and is shown as-is; an instant
 * (Date, timestamp or ISO date-time) is converted to Karachi time first.
 * @param {string | number | Date} value
 */
function toDisplayDate(value) {
  if (isIsoDate(value)) return { date: parseISO(value), options: {} };
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) throw new RangeError(`Invalid date: ${value}`);
  return { date, options: { in: inKarachi } };
}

const DATE_PATTERNS = Object.freeze({
  compact: 'EEE, d MMM', // Fri, 11 Dec
  long: 'd MMMM yyyy', // 11 December 2026
});

/**
 * @param {string | number | Date} value business date or instant
 * @param {'compact' | 'long'} [style]
 * @returns {string}
 */
export function formatDate(value, style = 'compact') {
  const pattern = DATE_PATTERNS[style];
  if (!pattern) throw new RangeError(`Unknown date style "${style}"`);
  const { date, options } = toDisplayDate(value);
  return format(date, pattern, options);
}

/**
 * Date and time of an instant in Karachi, for timelines: "Fri, 11 Dec, 14:05".
 * @param {string | number | Date} value
 */
export function formatDateTime(value) {
  const { date, options } = toDisplayDate(value);
  return format(date, 'EEE, d MMM, HH:mm', options);
}

/**
 * Compact inclusive range: "11 to 13 Dec", "28 Dec to 2 Jan",
 * "28 Dec 2026 to 2 Jan 2027" across years, "11 Dec" for one day.
 * @param {string} from business date
 * @param {string} to business date
 */
export function formatRange(from, to) {
  const start = toDisplayDate(from).date;
  const end = toDisplayDate(to).date;
  if (from === to) return format(start, 'd MMM');
  if (start.getFullYear() !== end.getFullYear()) {
    return `${format(start, 'd MMM yyyy')} to ${format(end, 'd MMM yyyy')}`;
  }
  if (start.getMonth() === end.getMonth()) {
    return `${format(start, 'd')} to ${format(end, 'd MMM')}`;
  }
  return `${format(start, 'd MMM')} to ${format(end, 'd MMM')}`;
}

/**
 * Time left until an instant, rounded down to minutes: "5 h 12 min", "12 min",
 * "under 1 min"; "0 min" once it has passed.
 * @param {string | number | Date} until
 * @param {Date} [now]
 */
export function formatTimeLeft(until, now = new Date()) {
  const ms = new Date(until).getTime() - now.getTime();
  if (ms <= 0) return '0 min';
  const minutes = Math.floor(ms / 60_000);
  if (minutes === 0) return 'under 1 min';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/**
 * "1 day", "3 days" (never nights).
 * @param {number} days
 */
export function formatDays(days) {
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

/**
 * "2022 Toyota Corolla Altis": year, make, model and variant, skipping what is missing.
 * @param {{ year?: number | null, make?: string | null, model?: string | null,
 *   variant?: string | null }} vehicle
 * @param {string} [fallback] when nothing is filled in yet (a new draft)
 */
export function vehicleTitle(vehicle, fallback = 'Untitled car') {
  const parts = [vehicle.year, vehicle.make, vehicle.model, vehicle.variant].filter(
    (part) => part !== null && part !== undefined && part !== '',
  );
  return parts.length > 0 ? parts.join(' ') : fallback;
}

const MONTH_PATTERNS = Object.freeze({
  short: 'MMM', // Dec
  long: 'MMMM yyyy', // December 2026
});

/**
 * A calendar month written 'YYYY-MM': "Dec" or "December 2026".
 * @param {string} month
 * @param {'short' | 'long'} [style]
 */
export function formatMonth(month, style = 'short') {
  const pattern = MONTH_PATTERNS[style];
  if (!pattern) throw new RangeError(`Unknown month style "${style}"`);
  const first = `${month}-01`;
  if (!isIsoDate(first)) throw new RangeError(`Expected a YYYY-MM month, got "${month}"`);
  return format(parseISO(first), pattern);
}

/**
 * Column heading parts for a calendar day: { weekday: "Tue", day: "15" }.
 * @param {string} date business date
 */
export function formatCalendarDay(date) {
  const { date: day } = toDisplayDate(date);
  return { weekday: format(day, 'EEE'), day: format(day, 'd') };
}
