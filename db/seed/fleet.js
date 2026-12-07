/**
 * Builds users, dealerships, the feature catalogue and the 40-car fleet as rows
 * ready to insert (snake_case), plus camelCase vehicle objects for booking generation.
 */
import { vehicleTitle } from '@autolink/shared';

import { BASE_FEATURES, CUSTOMERS, DEALERSHIPS, FEATURES, MODELS } from './data.js';
import { PHOTO_SIZE, imageKey } from './images.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const daysAgo = (now, days) => new Date(now.getTime() - days * DAY_MS);

/** Listings that are not active, to show every status in the dashboard. */
const STATUS_OVERRIDES = {
  'Prestige Rentals:cclass': 'paused',
  'Shalimar Car Hire:apv': 'archived',
  'Seaview Motors:zsev': 'draft',
  'Capital Car Rentals:cultus': 'draft',
  'Margalla Auto Hire:tucson': 'paused',
};

const CUSTOM_RULES = [
  'No off-road driving.',
  'Return the car washed or pay a Rs 1,500 cleaning fee.',
  'Tolls and parking are paid by the renter.',
];

/**
 * @param {{ rng: ReturnType<import('./random.js').createRandom>, now: Date, admin: { email: string }, hashes: Record<string, string> }} input
 */
export function buildPeople({ rng, now, admin, hashes }) {
  const user = (fields) => ({
    id: rng.uuid(),
    avatar_url: null,
    status: 'active',
    token_version: 0,
    ...fields,
    updated_at: fields.created_at,
  });

  const adminUser = user({
    email: admin.email,
    password_hash: hashes.admin,
    full_name: 'AutoLink Admin',
    phone: null,
    role: 'admin',
    created_at: daysAgo(now, 800),
  });

  const dealers = DEALERSHIPS.map((d, i) => {
    const owner = user({
      email: d.email,
      password_hash: hashes.dealer,
      full_name: d.owner,
      phone: d.phone,
      role: 'dealer',
      created_at: daysAgo(now, 700 - i * 70),
    });
    const dealership = {
      id: rng.uuid(),
      user_id: owner.id,
      business_name: d.businessName,
      logo_url: null,
      address_line: d.addressLine,
      area: d.area,
      city: d.city,
      phone: d.phone,
      opening_hours: d.openingHours,
      about: d.about,
      ...defaultTermsFor(i),
      created_at: owner.created_at,
      updated_at: owner.created_at,
    };
    return { owner, dealership, cars: d.cars };
  });

  const customers = CUSTOMERS.map((c, i) =>
    user({
      email: c.email,
      password_hash: hashes.customer,
      full_name: c.fullName,
      phone: c.phone,
      role: 'customer',
      created_at: daysAgo(now, 30 + i * 37),
    }),
  );

  return {
    users: [adminUser, ...dealers.map((d) => d.owner), ...customers],
    dealers,
    customers,
  };
}

/**
 * Default terms for new cars (migration 0017). The last two dealerships keep none,
 * so the demo also shows a dealership that has not set defaults.
 * @param {number} index dealership position
 */
function defaultTermsFor(index) {
  const none = {
    default_driver_option: null,
    default_driver_fee_per_day: null,
    default_weekly_discount_pct: null,
    default_monthly_discount_pct: null,
    default_deposit_amount: null,
    default_km_per_day: null,
    default_extra_km_fee: null,
    default_instant_book: null,
  };
  if (index >= 4) return none;
  return {
    default_driver_option: index % 2 === 0 ? 'both' : 'self',
    default_driver_fee_per_day: index % 2 === 0 ? 3000 : null,
    default_weekly_discount_pct: [5, 10, 10, 15][index],
    default_monthly_discount_pct: [15, 20, 25, 25][index],
    default_deposit_amount: [30000, 40000, 50000, 25000][index],
    default_km_per_day: [200, 250, 200, 300][index],
    default_extra_km_fee: [20, 25, 30, 20][index],
    default_instant_book: index === 1,
  };
}

/**
 * Default rules for the dealerships that have default terms. Built after everything
 * else so the extra random ids do not shift the rest of the seed.
 * @param {ReturnType<import('./random.js').createRandom>} rng
 * @param {{ dealership: Record<string, any> }[]} dealers
 */
export function buildDefaultRules(rng, dealers) {
  return dealers
    .filter((d) => d.dealership.default_driver_option !== null)
    .flatMap(({ dealership }) =>
      [
        { rule_key: 'no_smoking', custom_text: null, fine_amount: 5000 },
        { rule_key: 'same_fuel', custom_text: null, fine_amount: null },
      ].map((rule) => ({
        id: rng.uuid(),
        dealership_id: dealership.id,
        ...rule,
        created_at: dealership.created_at,
      })),
    );
}

/** @param {ReturnType<import('./random.js').createRandom>} rng */
export function buildFeatures(rng) {
  return FEATURES.map((f) => ({ id: rng.uuid(), group: f.group, name: f.name, slug: f.slug }));
}

/** Pricing terms that vary across the fleet but stay deterministic. */
function termsFor(index, spec) {
  const weekly = [0, 5, 10, 10, 15][index % 5];
  const deposit = Math.min(1_000_000, Math.round((spec.price * 4) / 5000) * 5000);
  return {
    pricePerDay: spec.price,
    driverOption: spec.driverOption,
    driverFeePerDay: spec.driverOption === 'self' ? null : spec.driverFee,
    weeklyDiscountPct: weekly,
    monthlyDiscountPct: Math.min(50, weekly + [10, 10, 15][index % 3]),
    depositAmount: deposit,
    kmPerDay: [150, 200, 250, 300][index % 4],
    extraKmFee: [15, 20, 25, 30, 40][index % 5],
    instantBook: index % 3 === 0,
  };
}

function describe(spec, dealership) {
  const gearbox = spec.transmission === 'automatic' ? 'Automatic' : 'Manual';
  return (
    `${spec.year} ${spec.make} ${spec.model} ${spec.variant}. ${gearbox}, ${spec.fuel}, ` +
    `${spec.seats} seats. Serviced on schedule and cleaned after every trip. ` +
    `Pickup from ${dealership.area}, ${dealership.city}.`
  );
}

function vehicleRow(id, spec, terms, dealership, status, createdAt) {
  const draft = status === 'draft';
  return {
    id,
    dealership_id: dealership.id,
    make: spec.make,
    model: spec.model,
    variant: spec.variant,
    year: spec.year,
    category: spec.category,
    transmission: spec.transmission,
    fuel: spec.fuel,
    seats: spec.seats,
    bags: spec.bags,
    description: describe(spec, dealership),
    city: dealership.city,
    pickup_area: dealership.area,
    // A draft has finished step 1 only.
    price_per_day: draft ? null : terms.pricePerDay,
    driver_option: draft ? null : terms.driverOption,
    driver_fee_per_day: draft ? null : terms.driverFeePerDay,
    weekly_discount_pct: draft ? 0 : terms.weeklyDiscountPct,
    monthly_discount_pct: draft ? 0 : terms.monthlyDiscountPct,
    deposit_amount: draft ? null : terms.depositAmount,
    km_per_day: draft ? null : terms.kmPerDay,
    extra_km_fee: draft ? null : terms.extraKmFee,
    instant_book: draft ? false : terms.instantBook,
    status,
    created_at: createdAt,
    updated_at: createdAt,
  };
}

function rulesFor(rng, vehicleId, spec) {
  const rule = (ruleKey, extra = {}) => ({
    id: rng.uuid(),
    vehicle_id: vehicleId,
    rule_key: ruleKey,
    custom_text: null,
    fine_amount: null,
    ...extra,
  });
  const rules = [rule('no_smoking', { fine_amount: 5000 }), rule('same_fuel')];
  if (rng.chance(0.5)) rules.push(rule('no_pets', { fine_amount: 3000 }));
  if (spec.category === 'luxury' || rng.chance(0.25)) rules.push(rule('no_intercity'));
  if (rng.chance(0.3)) rules.push(rule('custom', { custom_text: rng.pick(CUSTOM_RULES) }));
  return rules;
}

/**
 * @param {{ rng: ReturnType<import('./random.js').createRandom>, dealers: ReturnType<typeof buildPeople>['dealers'], features: ReturnType<typeof buildFeatures> }} input
 */
export function buildFleet({ rng, dealers, features }) {
  const featureIdBySlug = new Map(features.map((f) => [f.slug, f.id]));
  const out = { vehicles: [], vehicleRows: [], vehicleFeatures: [], rules: [], images: [] };
  let index = 0;

  for (const { owner, dealership, cars } of dealers) {
    for (const key of cars) {
      const spec = MODELS[key];
      const id = rng.uuid();
      const status = STATUS_OVERRIDES[`${dealership.business_name}:${key}`] ?? 'active';
      const terms = termsFor(index, spec);
      const createdAt = new Date(dealership.created_at.getTime() + (index % 9) * 7 * DAY_MS);
      out.vehicleRows.push(vehicleRow(id, spec, terms, dealership, status, createdAt));
      out.vehicles.push({
        id,
        status,
        dealershipId: dealership.id,
        dealershipName: dealership.business_name,
        dealerUserId: owner.id,
        // Same title the app shows, so seeded and live notifications read alike.
        label: vehicleTitle(spec),
        category: spec.category,
        modelKey: key,
        ...terms,
      });

      const extras = rng.sample(
        features.map((f) => f.slug),
        rng.int(1, 2),
      );
      const slugs = new Set([...BASE_FEATURES, ...spec.features, ...extras]);
      slugs.forEach((slug) =>
        out.vehicleFeatures.push({ vehicle_id: id, feature_id: featureIdBySlug.get(slug) }),
      );
      out.rules.push(...rulesFor(rng, id, spec));

      // One real photo per model (db/seed/photos); drafts have none, as when listing.
      if (status !== 'draft') {
        const imageId = rng.uuid();
        out.images.push({
          id: imageId,
          vehicle_id: id,
          position: 0,
          is_cover: true,
          key_400: imageKey(id, imageId, 400),
          key_800: imageKey(id, imageId, 800),
          key_1600: imageKey(id, imageId, 1600),
          width: PHOTO_SIZE.width,
          height: PHOTO_SIZE.height,
          created_at: createdAt,
        });
      }
      index += 1;
    }
  }
  return out;
}
