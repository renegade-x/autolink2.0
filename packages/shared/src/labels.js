/**
 * Display labels for enum values, so every screen names things the same way.
 */
import {
  DRIVER_OPTIONS,
  FEATURE_GROUPS,
  FUEL_TYPES,
  PAYMENT_METHOD_VALUES,
  PAYMENT_STATUS_VALUES,
  ROLE_VALUES,
  RULE_KEYS,
  TRANSMISSIONS,
  USER_STATUSES,
  VEHICLE_CATEGORIES,
} from './constants.js';

/** Builds a frozen map and checks it names every value (a missed value is a bug). */
function labelsFor(values, labels) {
  const missing = values.filter((value) => !(value in labels));
  if (missing.length > 0) throw new Error(`Missing labels for: ${missing.join(', ')}`);
  return Object.freeze(labels);
}

export const CATEGORY_LABELS = labelsFor(VEHICLE_CATEGORIES, {
  suv: 'SUV',
  sedan: 'Sedan',
  hatchback: 'Hatchback',
  luxury: 'Luxury',
  van: 'Van',
  pickup: 'Pickup',
});

export const TRANSMISSION_LABELS = labelsFor(TRANSMISSIONS, {
  automatic: 'Automatic',
  manual: 'Manual',
});

export const FUEL_LABELS = labelsFor(FUEL_TYPES, {
  petrol: 'Petrol',
  diesel: 'Diesel',
  hybrid: 'Hybrid',
  electric: 'Electric',
});

export const DRIVER_OPTION_LABELS = labelsFor(Object.values(DRIVER_OPTIONS), {
  self: 'Self-drive',
  driver: 'With driver',
  both: 'Both',
});

export const RULE_LABELS = labelsFor(Object.values(RULE_KEYS), {
  no_smoking: 'No smoking',
  same_fuel: 'Return with the same fuel level',
  no_intercity: 'No travel outside the city',
  no_pets: 'No pets',
  custom: 'Custom rule',
});

export const FEATURE_GROUP_LABELS = labelsFor(FEATURE_GROUPS, {
  comfort: 'Comfort',
  safety: 'Safety',
  connectivity: 'Connectivity',
  family: 'Family',
});

/**
 * Select options for an enum, in its defined order.
 * @param {Readonly<Record<string, string>>} labels
 * @returns {{ value: string, label: string }[]}
 */
export const optionsFrom = (labels) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

export const PAYMENT_METHOD_LABELS = labelsFor(PAYMENT_METHOD_VALUES, {
  card: 'Card',
  cash: 'Cash at pickup',
});

export const PAYMENT_STATUS_LABELS = labelsFor(PAYMENT_STATUS_VALUES, {
  authorised: 'Authorised',
  paid: 'Paid',
  due_at_pickup: 'Due at pickup',
  refunded: 'Refunded',
  void: 'Void',
});

export const ROLE_LABELS = labelsFor(ROLE_VALUES, {
  customer: 'Customer',
  dealer: 'Dealer',
  admin: 'Admin',
});

export const USER_STATUS_LABELS = labelsFor(USER_STATUSES, {
  active: 'Active',
  suspended: 'Suspended',
});
