/**
 * The five steps of the car form (PRD 5.3) and how API values become form values.
 */
import { VEHICLE_TERM_KEYS } from '@autolink/shared';

export const STEPS = Object.freeze([
  { number: 1, key: 'basics', label: 'Basics' },
  { number: 2, key: 'pricing', label: 'Pricing and terms' },
  { number: 3, key: 'features', label: 'Features and rules' },
  { number: 4, key: 'photos', label: 'Photos' },
  { number: 5, key: 'availability', label: 'Availability' },
]);

/** Reads ?step=, falling back to 1 for anything that is not a step number. */
export function stepFromParam(value) {
  const number = Number.parseInt(value ?? '', 10);
  return STEPS.some((step) => step.number === number) ? number : 1;
}

/** @param {string} id @param {number} step */
export const stepPath = (id, step) => `/dealer/fleet/${id}/edit?step=${step}`;

const TEXT_BASICS = ['make', 'model', 'variant', 'description', 'pickupArea'];
const CHOICE_BASICS = ['category', 'transmission', 'fuel', 'city'];
const NUMBER_BASICS = ['year', 'seats', 'bags'];
export const BASICS_FIELDS = [...TEXT_BASICS, ...CHOICE_BASICS, ...NUMBER_BASICS];
export const PRICING_FIELDS = ['pricePerDay', ...VEHICLE_TERM_KEYS];

/**
 * Text and choices start as ''; numbers stay undefined so the schema says "Enter …"
 * (register() keeps untouched defaults as they are).
 * @param {Record<string, any>} [vehicle]
 */
export function basicsToForm(vehicle = {}) {
  return {
    ...Object.fromEntries([...TEXT_BASICS, ...CHOICE_BASICS].map((k) => [k, vehicle[k] ?? ''])),
    ...Object.fromEntries(NUMBER_BASICS.map((k) => [k, vehicle[k] ?? undefined])),
  };
}

/** @param {Record<string, any>} vehicle */
export function pricingToForm(vehicle) {
  const numbers = PRICING_FIELDS.filter((k) => k !== 'driverOption' && k !== 'instantBook');
  return {
    ...Object.fromEntries(numbers.map((k) => [k, vehicle[k] ?? undefined])),
    driverOption: vehicle.driverOption ?? null,
    instantBook: vehicle.instantBook ?? false,
  };
}
