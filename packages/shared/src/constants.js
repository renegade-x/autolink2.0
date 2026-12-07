/**
 * Every fixed value shared by client, server and database code.
 * Numbers come from PRD section 6 unless noted; change them here only.
 */

export const APP_TIMEZONE = 'Asia/Karachi';

/** @param {readonly string[]} values */
const freeze = (values) => Object.freeze([...values]);

export const ROLES = Object.freeze({ CUSTOMER: 'customer', DEALER: 'dealer', ADMIN: 'admin' });
export const ROLE_VALUES = freeze(Object.values(ROLES));
/** Roles a person can choose at sign-up (admin is seeded only). */
export const SIGNUP_ROLES = freeze([ROLES.CUSTOMER, ROLES.DEALER]);

/** Who can act on a booking: the roles plus the system (expiry job, admin removal). */
export const ACTORS = Object.freeze({ ...ROLES, SYSTEM: 'system' });

export const USER_STATUS = Object.freeze({ ACTIVE: 'active', SUSPENDED: 'suspended' });
export const USER_STATUSES = freeze(Object.values(USER_STATUS));

export const VEHICLE_CATEGORIES = freeze(['suv', 'sedan', 'hatchback', 'luxury', 'van', 'pickup']);
export const TRANSMISSIONS = freeze(['automatic', 'manual']);
export const FUEL_TYPES = freeze(['petrol', 'diesel', 'hybrid', 'electric']);

export const DRIVER_OPTIONS = Object.freeze({ SELF: 'self', DRIVER: 'driver', BOTH: 'both' });
export const DRIVER_OPTION_VALUES = freeze(Object.values(DRIVER_OPTIONS));
/** Search toggle: what the customer wants. */
export const RENTAL_KINDS = Object.freeze({ SELF_DRIVE: 'self', WITH_DRIVER: 'driver' });
export const RENTAL_KIND_VALUES = freeze(Object.values(RENTAL_KINDS));

export const VEHICLE_STATUSES = Object.freeze({
  DRAFT: 'draft',
  ACTIVE: 'active',
  PAUSED: 'paused',
  ARCHIVED: 'archived',
  REMOVED: 'removed',
});
export const VEHICLE_STATUS_VALUES = freeze(Object.values(VEHICLE_STATUSES));
/** Statuses a dealer may set directly (draft → active goes through publish). */
export const DEALER_VEHICLE_STATUSES = freeze([
  VEHICLE_STATUSES.ACTIVE,
  VEHICLE_STATUSES.PAUSED,
  VEHICLE_STATUSES.ARCHIVED,
]);

export const BOOKING_STATUSES = Object.freeze({
  PENDING: 'pending',
  CONFIRMED: 'confirmed',
  ACTIVE: 'active',
  COMPLETED: 'completed',
  DECLINED: 'declined',
  CANCELLED: 'cancelled',
  EXPIRED: 'expired',
});
export const BOOKING_STATUS_VALUES = freeze(Object.values(BOOKING_STATUSES));
/** Statuses that hold the car's dates (the exclusion constraint's WHERE clause). */
export const BLOCKING_BOOKING_STATUSES = freeze([
  BOOKING_STATUSES.PENDING,
  BOOKING_STATUSES.CONFIRMED,
  BOOKING_STATUSES.ACTIVE,
]);

export const BOOKING_TABS = Object.freeze({
  UPCOMING: 'upcoming',
  ACTIVE: 'active',
  PAST: 'past',
  CANCELLED: 'cancelled',
});
export const BOOKING_TAB_VALUES = freeze(Object.values(BOOKING_TABS));

export const PAYMENT_METHODS = Object.freeze({ CARD: 'card', CASH: 'cash' });
export const PAYMENT_METHOD_VALUES = freeze(Object.values(PAYMENT_METHODS));
export const PAYMENT_STATUSES = Object.freeze({
  AUTHORISED: 'authorised',
  PAID: 'paid',
  DUE_AT_PICKUP: 'due_at_pickup',
  REFUNDED: 'refunded',
  VOID: 'void',
});
export const PAYMENT_STATUS_VALUES = freeze(Object.values(PAYMENT_STATUSES));

export const FEATURE_GROUPS = freeze(['comfort', 'safety', 'connectivity', 'family']);

export const RULE_KEYS = Object.freeze({
  NO_SMOKING: 'no_smoking',
  SAME_FUEL: 'same_fuel',
  NO_INTERCITY: 'no_intercity',
  NO_PETS: 'no_pets',
  CUSTOM: 'custom',
});
export const RULE_KEY_VALUES = freeze(Object.values(RULE_KEYS));

export const CITIES = freeze([
  'Lahore',
  'Karachi',
  'Islamabad',
  'Rawalpindi',
  'Faisalabad',
  'Multan',
  'Peshawar',
]);

export const SEARCH_SORTS = freeze(['recommended', 'price_asc', 'price_desc', 'newest', 'rating']);
export const DEFAULT_SEARCH_SORT = 'recommended';

export const PAGINATION = Object.freeze({ DEFAULT_PAGE_SIZE: 12, MAX_PAGE_SIZE: 48 });

export const IMAGE_WIDTHS = freeze([400, 800, 1600]);
/** Avatars are cropped to a square of this many pixels. */
export const AVATAR_SIZE = 256;
/** Dealership logos: fitted inside a square of this size, transparent padding. */
export const LOGO_SIZE = 256;
/** MIME types accepted after browser-side HEIC conversion (checked again by content on the server). */
export const ACCEPTED_IMAGE_TYPES = freeze(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
/** Converted to JPEG in the browser before upload. */
export const CONVERTIBLE_IMAGE_TYPES = freeze(['image/heic', 'image/heif']);

/** Domain events emitted by the server (ARCHITECTURE 6.5). */
export const DOMAIN_EVENTS = Object.freeze({
  BOOKING_REQUESTED: 'booking.requested',
  BOOKING_CONFIRMED: 'booking.confirmed',
  BOOKING_DECLINED: 'booking.declined',
  BOOKING_CANCELLED: 'booking.cancelled',
  BOOKING_EXPIRED: 'booking.expired',
  BOOKING_STARTED: 'booking.started',
  BOOKING_COMPLETED: 'booking.completed',
  BOOKING_EXPIRING: 'booking.expiring',
  REVIEW_CREATED: 'review.created',
  REVIEW_REPLIED: 'review.replied',
  VEHICLE_REMOVED: 'vehicle.removed',
});

/**
 * Numeric limits. PRD 6 values, plus a few the PRD leaves open (marked "agent"),
 * recorded in PROGRESS.md decisions.
 */
export const LIMITS = Object.freeze({
  FULL_NAME: { min: 2, max: 50 },
  EMAIL_MAX: 254,
  PASSWORD: { min: 8, max: 64 },
  /** Admin accounts (npm run admin:create) hold more power, so a longer minimum. */
  ADMIN_PASSWORD_MIN: 12,
  PHONE_DIGITS: { min: 10, max: 15 },
  BUSINESS_NAME: { min: 2, max: 80 },
  ADDRESS_LINE: { min: 5, max: 160 },
  AREA: { min: 2, max: 60 },
  OPENING_HOURS: { min: 2, max: 120 }, // agent
  ABOUT_MAX: 1000, // agent
  MAKE: { min: 2, max: 40 }, // agent
  MODEL: { min: 1, max: 40 }, // agent
  VARIANT_MAX: 40, // agent
  VEHICLE_YEAR_MIN: 1990,
  /** Max year = current Karachi year + this. */
  VEHICLE_YEAR_AHEAD: 1,
  PRICE_PER_DAY: { min: 1_000, max: 500_000 },
  DRIVER_FEE_PER_DAY: { min: 0, max: 50_000 },
  DISCOUNT_PCT: { min: 0, max: 50 },
  DEPOSIT: { min: 0, max: 1_000_000 },
  KM_PER_DAY: { min: 50, max: 1_000 },
  EXTRA_KM_FEE: { min: 0, max: 1_000 },
  SEATS: { min: 2, max: 9 },
  BAGS: { min: 0, max: 8 },
  DESCRIPTION_MAX: 1000,
  FEATURES_MAX: 50, // agent
  RULES_MAX: 10, // agent
  RULE_CUSTOM_TEXT: { min: 3, max: 120 }, // agent
  RULE_FINE: { min: 0, max: 100_000 }, // agent
  PHOTOS: { min: 1, max: 10 },
  PHOTO_MAX_BYTES: 10 * 1024 * 1024,
  RENTAL_DAYS: { min: 1, max: 30 },
  BLACKOUT_DAYS: { min: 1, max: 90 },
  BLACKOUT_REASON_MAX: 120, // agent
  RATING: { min: 1, max: 5 },
  REVIEW_COMMENT_MAX: 500,
  REVIEW_WINDOW_DAYS: 30,
  REPLY: { min: 1, max: 500 },
  REASON: { min: 5, max: 200 },
  ODOMETER: { min: 0, max: 2_000_000 },
  COMPARE: { min: 2, max: 3 },
  SEARCH_TEXT_MAX: 100, // agent (admin search box)
  AVAILABILITY_RANGE_MAX_DAYS: 120,
  CALENDAR_RANGE_MAX_DAYS: 62,
  EARNINGS_RANGE_MAX_DAYS: 366, // agent
  SIMILAR_VEHICLES_MAX: 4,
  CARD_NUMBER_DIGITS: { min: 13, max: 19 },
  CARD_NAME: { min: 2, max: 50 },
});

/** Business timing rules (PRD 5.5, 5.8). */
export const BOOKING_RULES = Object.freeze({
  WEEKLY_DISCOUNT_MIN_DAYS: 7,
  MONTHLY_DISCOUNT_MIN_DAYS: 28,
  CANCELLATION_NOTICE_HOURS: 24,
  REQUEST_EXPIRY_HOURS: 24,
  /** booking.expiring fires this long before expiry. */
  EXPIRY_WARNING_HOURS: 2,
  GREAT_DEAL_BELOW_AVG_PCT: 10,
});

/** API error codes the client acts on (the rest are shown as written). */
export const ERROR_CODES = Object.freeze({
  BOOKING_OVERLAP: 'BOOKING_OVERLAP',
  VEHICLE_NOT_BOOKABLE: 'VEHICLE_NOT_BOOKABLE',
  INVALID_TRANSITION: 'INVALID_TRANSITION',
  CANCELLATION_CLOSED: 'CANCELLATION_CLOSED',
  REQUEST_EXPIRED: 'REQUEST_EXPIRED',
  PICKUP_TOO_EARLY: 'PICKUP_TOO_EARLY',
  ALREADY_REMOVED: 'ALREADY_REMOVED',
  ADMIN_ACCOUNT: 'ADMIN_ACCOUNT',
});

/** Human-readable codes: no 0/O or 1/I, so they read back cleanly over the phone. */
export const REFERENCE_CODES = Object.freeze({
  ALPHABET: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
  BOOKING_PREFIX: 'AL-',
  BOOKING_LENGTH: 6,
  PAYMENT_PREFIX: 'PAY-',
  PAYMENT_LENGTH: 10,
});

export const NOTIFICATION_POLL_MS = 30_000;

/** Dealer dashboard rules (PRD 5.11). */
export const DASHBOARD = Object.freeze({
  /** A review at or below this rating raises a "low rating" alert. */
  LOW_RATING_MAX: 2, // agent
  /** How long a low rating stays "new" on the Overview. */
  LOW_RATING_RECENT_DAYS: 14, // agent
  /** Months shown in the Overview earnings chart, this month included. */
  OVERVIEW_CHART_MONTHS: 6, // agent
  /** Pending requests listed on the Overview. */
  OVERVIEW_REQUESTS: 3, // agent
});

/** Bookings that use car-days for utilisation (requests do not, until accepted). */
export const UTILISED_BOOKING_STATUSES = freeze([
  BOOKING_STATUSES.CONFIRMED,
  BOOKING_STATUSES.ACTIVE,
  BOOKING_STATUSES.COMPLETED,
]);

/** Cars whose days count as available for utilisation: listed or paused. */
export const UTILISATION_VEHICLE_STATUSES = freeze([
  VEHICLE_STATUSES.ACTIVE,
  VEHICLE_STATUSES.PAUSED,
]);

/** Cars shown as rows on the fleet calendar (archived and removed are hidden). */
export const CALENDAR_VEHICLE_STATUSES = freeze([
  VEHICLE_STATUSES.DRAFT,
  VEHICLE_STATUSES.ACTIVE,
  VEHICLE_STATUSES.PAUSED,
]);

/** Bookings drawn on the fleet calendar. */
export const CALENDAR_BOOKING_STATUSES = freeze([
  BOOKING_STATUSES.PENDING,
  BOOKING_STATUSES.CONFIRMED,
  BOOKING_STATUSES.ACTIVE,
  BOOKING_STATUSES.COMPLETED,
]);

/** Bar kinds on the fleet calendar (DESIGN_SYSTEM FleetCalendar). */
export const CALENDAR_BAR_KINDS = Object.freeze({
  BOOKED: 'booked',
  PENDING: 'pending',
  BLACKOUT: 'blackout',
});

/** Overview agenda item kinds. */
export const AGENDA_KINDS = Object.freeze({ PICKUP: 'pickup', RETURN: 'return' });

/** Overview alert kinds (PRD 5.11). */
export const ALERT_KINDS = Object.freeze({
  REQUEST_EXPIRING: 'request_expiring',
  NO_PHOTOS: 'no_photos',
  LOW_RATING: 'low_rating',
});

/** Earnings CSV header, in column order. Amounts are plain integers (PKR). */
export const EARNINGS_CSV_COLUMNS = freeze([
  'Reference',
  'Return date',
  'Car',
  'Customer',
  'Days',
  'Payment',
  'Trip total (PKR)',
  'Extra km (PKR)',
  'Earnings (PKR)',
]);
