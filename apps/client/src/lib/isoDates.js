/**
 * The calendar widget works with local Date objects; the app and API use
 * 'YYYY-MM-DD' business dates (Asia/Karachi). These convert between the two
 * without going through UTC, so a date never shifts by a day.
 */

/** '2026-12-20' → local midnight of that day. @param {string} iso */
export function isoToLocalDate(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/** Local Date → 'YYYY-MM-DD'. @param {Date} date */
export function localDateToIso(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
