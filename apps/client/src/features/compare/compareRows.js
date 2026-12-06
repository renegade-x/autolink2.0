/**
 * The rows of the compare table (DESIGN_SYSTEM compare page): how each value is
 * shown and, where one value is plainly better, how it is scored.
 */
import {
  BOOKING_RULES,
  CATEGORY_LABELS,
  DRIVER_OPTION_LABELS,
  DRIVER_OPTIONS,
  formatPKR,
  FUEL_LABELS,
  TRANSMISSION_LABELS,
} from '@autolink/shared';

/**
 * @typedef {object} CompareRow
 * @property {string} key
 * @property {string} label
 * @property {(car: Record<string, any>) => string | string[]} show
 * @property {(car: Record<string, any>) => number | null} [score] a number to rank by
 * @property {'low' | 'high'} [better] which end of `score` is the better deal
 */

const RENTAL_TYPE = {
  [DRIVER_OPTIONS.SELF]: () => DRIVER_OPTION_LABELS[DRIVER_OPTIONS.SELF],
  [DRIVER_OPTIONS.DRIVER]: (car) =>
    `${DRIVER_OPTION_LABELS[DRIVER_OPTIONS.DRIVER]} (+${formatPKR(car.driverFeePerDay)}/day)`,
  [DRIVER_OPTIONS.BOTH]: (car) =>
    `Self-drive, or with driver (+${formatPKR(car.driverFeePerDay)}/day)`,
};

const discount = (pct, days) => (pct > 0 ? `${pct}% off ${days}+ days` : 'None');

/** @type {CompareRow[]} */
export const COMPARE_ROWS = [
  {
    key: 'price',
    label: 'Price per day',
    show: (car) => formatPKR(car.pricePerDay),
    score: (car) => car.pricePerDay,
    better: 'low',
  },
  {
    key: 'rating',
    label: 'Rating',
    show: (car) =>
      car.reviewCount > 0
        ? `${car.avgRating.toFixed(1)} (${car.reviewCount} ${car.reviewCount === 1 ? 'review' : 'reviews'})`
        : 'New',
    score: (car) => (car.reviewCount > 0 ? car.avgRating : null),
    better: 'high',
  },
  { key: 'category', label: 'Type', show: (car) => CATEGORY_LABELS[car.category] },
  { key: 'year', label: 'Year', show: (car) => String(car.year) },
  {
    key: 'transmission',
    label: 'Transmission',
    show: (car) => TRANSMISSION_LABELS[car.transmission],
  },
  { key: 'fuel', label: 'Fuel', show: (car) => FUEL_LABELS[car.fuel] },
  {
    key: 'seats',
    label: 'Seats',
    show: (car) => String(car.seats),
    score: (car) => car.seats,
    better: 'high',
  },
  {
    key: 'bags',
    label: 'Bags',
    show: (car) => String(car.bags),
    score: (car) => car.bags,
    better: 'high',
  },
  {
    key: 'rentalType',
    label: 'Rental type',
    show: (car) => RENTAL_TYPE[car.driverOption](car),
  },
  {
    key: 'bookingType',
    label: 'Booking',
    show: (car) =>
      car.instantBook
        ? 'Instant: confirmed at once'
        : `Request: the dealer answers within ${BOOKING_RULES.REQUEST_EXPIRY_HOURS} hours`,
  },
  {
    key: 'deposit',
    label: 'Deposit',
    show: (car) => formatPKR(car.depositAmount),
    score: (car) => car.depositAmount,
    better: 'low',
  },
  {
    key: 'kmPerDay',
    label: 'Km included per day',
    show: (car) => `${car.kmPerDay} km`,
    score: (car) => car.kmPerDay,
    better: 'high',
  },
  {
    key: 'extraKm',
    label: 'Extra km',
    show: (car) => `${formatPKR(car.extraKmFee)}/km`,
    score: (car) => car.extraKmFee,
    better: 'low',
  },
  {
    key: 'weeklyDiscount',
    label: 'Weekly discount',
    show: (car) => discount(car.weeklyDiscountPct, BOOKING_RULES.WEEKLY_DISCOUNT_MIN_DAYS),
    score: (car) => car.weeklyDiscountPct,
    better: 'high',
  },
  {
    key: 'monthlyDiscount',
    label: 'Monthly discount',
    show: (car) => discount(car.monthlyDiscountPct, BOOKING_RULES.MONTHLY_DISCOUNT_MIN_DAYS),
    score: (car) => car.monthlyDiscountPct,
    better: 'high',
  },
  {
    key: 'features',
    label: 'Features',
    show: (car) => (car.features.length > 0 ? car.features.map((f) => f.name) : 'None listed'),
  },
  {
    key: 'cancellation',
    label: 'Cancellation',
    // One policy for every car today (PRD 5.8); kept so the table answers the question.
    show: () => `Free until ${BOOKING_RULES.CANCELLATION_NOTICE_HOURS} hours before pickup`,
  },
];

const sameText = (value) => (Array.isArray(value) ? [...value].sort().join('|') : value);

/**
 * Works out one row for the given cars: the values, whether they differ and which
 * cars are best. Nothing is "best" when the scores are all equal.
 * @param {CompareRow} row
 * @param {Record<string, any>[]} cars
 * @returns {{ values: (string | string[])[], differs: boolean, best: Set<string> }}
 */
export function evaluateRow(row, cars) {
  const values = cars.map((car) => row.show(car));
  const differs = new Set(values.map(sameText)).size > 1;
  const best = new Set();
  if (row.score && cars.length > 1) {
    const scores = cars.map((car) => row.score(car));
    const known = scores.filter((score) => score !== null);
    if (new Set(known).size > 1) {
      const top = row.better === 'low' ? Math.min(...known) : Math.max(...known);
      cars.forEach((car, i) => scores[i] === top && best.add(car.id));
    }
  }
  return { values, differs, best };
}
