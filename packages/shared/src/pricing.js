/**
 * Trip pricing (PRD 5.7). The browser and the server both call quote(); the
 * server's result is the one saved on the booking. All amounts are whole PKR.
 */
import { BOOKING_RULES, DRIVER_OPTIONS, LIMITS } from './constants.js';
import { daysInclusive } from './dates.js';

/**
 * @typedef {object} PricedVehicle
 * @property {number} pricePerDay
 * @property {'self' | 'driver' | 'both'} driverOption
 * @property {number | null} [driverFeePerDay]
 * @property {number} weeklyDiscountPct
 * @property {number} monthlyDiscountPct
 * @property {number} depositAmount
 * @property {number} kmPerDay
 * @property {number} extraKmFee
 */

/**
 * @typedef {object} Quote
 * @property {number} days
 * @property {boolean} withDriver
 * @property {number} dailyRate
 * @property {number} carSubtotal
 * @property {number} discountPct
 * @property {number} discountAmount
 * @property {number} driverFeePerDay fee used (0 when self-drive)
 * @property {number} driverTotal
 * @property {number} total car subtotal - discount + driver total
 * @property {number} depositAmount shown separately, not part of total
 * @property {number} kmPerDay
 * @property {number} kmIncluded
 * @property {number} extraKmFee
 */

/**
 * Whether the car offers the rental kind the customer picked.
 * @param {'self' | 'driver' | 'both'} driverOption the car's option
 * @param {boolean} withDriver the customer's choice
 */
export function isDriverChoiceAllowed(driverOption, withDriver) {
  if (driverOption === DRIVER_OPTIONS.BOTH) return true;
  return withDriver ? driverOption === DRIVER_OPTIONS.DRIVER : driverOption === DRIVER_OPTIONS.SELF;
}

/**
 * Length discount: monthly from 28 days, else weekly from 7 days, else none.
 * @param {number} days
 * @param {{ weeklyDiscountPct: number, monthlyDiscountPct: number }} vehicle
 */
export function discountPctForDays(days, { weeklyDiscountPct, monthlyDiscountPct }) {
  if (days >= BOOKING_RULES.MONTHLY_DISCOUNT_MIN_DAYS) return monthlyDiscountPct;
  if (days >= BOOKING_RULES.WEEKLY_DISCOUNT_MIN_DAYS) return weeklyDiscountPct;
  return 0;
}

/** @param {number} days */
function assertRentalLength(days) {
  const { min, max } = LIMITS.RENTAL_DAYS;
  if (!Number.isInteger(days) || days < min || days > max) {
    throw new RangeError(`Rental length must be ${min} to ${max} days, got ${days}`);
  }
}

/**
 * Prices a trip. Throws RangeError for an impossible request (bad length, or a
 * rental kind the car does not offer): validate input with the shared schemas first.
 * @param {{ vehicle: PricedVehicle, from: string, to: string, withDriver?: boolean }} input
 * @returns {Quote}
 */
export function quote({ vehicle, from, to, withDriver = false }) {
  const days = daysInclusive(from, to);
  assertRentalLength(days);
  if (!isDriverChoiceAllowed(vehicle.driverOption, withDriver)) {
    throw new RangeError(
      `This car is not offered ${withDriver ? 'with a driver' : 'for self-drive'}`,
    );
  }

  const dailyRate = vehicle.pricePerDay;
  const carSubtotal = dailyRate * days;
  const discountPct = discountPctForDays(days, vehicle);
  const discountAmount = Math.round((carSubtotal * discountPct) / 100);
  const driverFeePerDay = withDriver ? (vehicle.driverFeePerDay ?? 0) : 0;
  const driverTotal = driverFeePerDay * days;

  return {
    days,
    withDriver,
    dailyRate,
    carSubtotal,
    discountPct,
    discountAmount,
    driverFeePerDay,
    driverTotal,
    total: carSubtotal - discountAmount + driverTotal,
    depositAmount: vehicle.depositAmount,
    kmPerDay: vehicle.kmPerDay,
    kmIncluded: vehicle.kmPerDay * days,
    extraKmFee: vehicle.extraKmFee,
  };
}

/**
 * Extra-km charge at return:
 * max(0, (end - start) - kmPerDay × days) × extraKmFee.
 * @param {{ startOdometer: number, endOdometer: number, kmPerDay: number, days: number, extraKmFee: number }} input
 * @returns {number} whole PKR
 */
export function extraKmCharge({ startOdometer, endOdometer, kmPerDay, days, extraKmFee }) {
  if (endOdometer < startOdometer) {
    throw new RangeError('End odometer cannot be lower than start odometer');
  }
  const extraKm = Math.max(0, endOdometer - startOdometer - kmPerDay * days);
  return extraKm * extraKmFee;
}
