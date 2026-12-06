/**
 * Earnings CSV (PRD 5.11). Plain integers for money so spreadsheets can sum them.
 */
import { EARNINGS_CSV_COLUMNS, PAYMENT_METHOD_LABELS, vehicleTitle } from '@autolink/shared';

/** Cells starting with these run as formulas in spreadsheet apps. */
const FORMULA_START = /^[=+\-@\t\r]/;

/**
 * One CSV cell: quoted when needed, formula-looking text defused.
 * @param {string | number} value
 */
export function csvCell(value) {
  if (typeof value === 'number') return String(value);
  const text = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/**
 * The CSV document: header plus one row per trip, CRLF line ends (RFC 4180).
 * @param {Awaited<ReturnType<typeof import('./dealer.service.js').getEarningLines>>} lines
 */
export function earningsCsv(lines) {
  const rows = lines.map((l) => [
    l.reference,
    l.returnDate,
    vehicleTitle(l.vehicle),
    l.customerName,
    l.days,
    PAYMENT_METHOD_LABELS[l.paymentMethod] ?? l.paymentMethod,
    l.total,
    l.extraKmCharge,
    l.earned,
  ]);
  return (
    [EARNINGS_CSV_COLUMNS, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n'
  );
}
