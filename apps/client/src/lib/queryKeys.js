/** Every TanStack Query key in one place, so invalidation never misses one. */
export const queryKeys = Object.freeze({
  me: ['auth', 'me'],
  /** true after the user logged out in this tab (not after a session expired) */
  signedOut: ['auth', 'signedOut'],
  features: ['features'],
  dealership: ['dealer', 'dealership'],
  /** Every fleet page; pass params for one page. */
  fleet: (params) => (params ? ['dealer', 'fleet', params] : ['dealer', 'fleet']),
  vehicle: (id) => ['dealer', 'vehicle', id],
  /** Public catalogue (PRD 5.5, 5.6). */
  search: (query) => ['vehicles', 'search', query],
  publicVehicle: (id) => ['vehicles', id],
  availability: (id, from, to) => ['vehicles', id, 'availability', from, to],
  similar: (id) => ['vehicles', id, 'similar'],
  quote: (input) => ['quote', input],
  /** The customer's saved cars (also drives every heart). */
  favourites: ['favourites'],
  compare: (ids) => ['vehicles', 'compare', ids],
  /** The customer's bookings: every list and detail starts with 'bookings'. */
  bookings: ['bookings'],
  myBookings: (tab, page) => ['bookings', 'list', tab, page],
  booking: (id) => ['bookings', id],
  receipt: (id) => ['bookings', id, 'receipt'],
  /** The dealer's requests and bookings pages. */
  dealerRequests: ['dealer', 'requests'],
  /** The signed-in user's notifications: every key starts with 'notifications'. */
  notifications: ['notifications'],
  notificationList: (page, pageSize) => ['notifications', 'list', page, pageSize],
  unreadCount: ['notifications', 'unread'],
  dealerBookings: (params) => (params ? ['dealer', 'bookings', params] : ['dealer', 'bookings']),
  /** Reviews (PRD 5.12): public lists per car and dealership, and the dealer's own. */
  vehicleReviews: (id) => ['vehicles', id, 'reviews'],
  publicDealership: (id) => ['dealerships', id],
  dealershipFleet: (id) => ['dealerships', id, 'vehicles'],
  dealershipReviews: (id) => ['dealerships', id, 'reviews'],
  dealerReviews: (params) => (params ? ['dealer', 'reviews', params] : ['dealer', 'reviews']),
  /** Dashboard read models (PRD 5.11); under 'dealer' so booking changes refresh them. */
  dealerOverview: ['dealer', 'overview'],
  fleetCalendar: (from, to) => ['dealer', 'calendar', from, to],
  earnings: (from, to) => ['dealer', 'earnings', from, to],
  /** A car's blackouts; under vehicle(id), so car invalidation covers them. */
  vehicleBlocks: (id) => ['dealer', 'vehicle', id, 'blocks'],
  /** Admin panel lists (PRD 3); every key starts with 'admin'. */
  admin: ['admin'],
  adminUsers: (params) => ['admin', 'users', params],
  adminVehicles: (params) => ['admin', 'vehicles', params],
});
