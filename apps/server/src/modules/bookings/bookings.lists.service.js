/**
 * Booking lists: the customer's My Bookings tabs (PRD 5.10) and the dealer's
 * Requests and Bookings pages (PRD 5.11).
 */
import { BOOKING_STATUSES, BOOKING_TABS, requestExpiresAt, TAB_STATUSES } from '@autolink/shared';

import * as lists from './bookings.lists.repository.js';
import { coverUrls } from './bookings.service.js';

/** Soonest trip first while it is ahead; most recent first once it is over. */
const TAB_ORDERS = Object.freeze({
  [BOOKING_TABS.UPCOMING]: 'startAsc',
  [BOOKING_TABS.ACTIVE]: 'startAsc',
  [BOOKING_TABS.PAST]: 'endDesc',
  [BOOKING_TABS.CANCELLED]: 'updatedDesc',
});

/** @param {Awaited<ReturnType<typeof lists.listBookings>>['items'][number]} item */
function toItemView({ vehicle, ...item }) {
  const { coverKeys, ...car } = vehicle;
  return { ...item, vehicle: { ...car, coverUrls: coverUrls(coverKeys) } };
}

const page = ({ items, total }, { page: number, pageSize }) => ({
  items: items.map(toItemView),
  page: number,
  pageSize,
  total,
});

/**
 * GET /bookings?tab (customer). The customer's own contact is left out.
 * @param {string} customerId
 * @param {{ tab: string, page: number, pageSize: number }} options
 */
export async function listMyBookings(customerId, options) {
  const result = await lists.listBookings(
    { customerId, statuses: TAB_STATUSES[options.tab] },
    { order: TAB_ORDERS[options.tab], ...options },
  );
  const view = page(result, options);
  return { ...view, items: view.items.map(({ customer: _self, ...item }) => item) };
}

/**
 * GET /dealer/requests: every pending request, the one expiring soonest first.
 * @param {string} dealerUserId
 */
export async function listDealerRequests(dealerUserId) {
  const { items } = await lists.listBookings(
    { dealerUserId, statuses: [BOOKING_STATUSES.PENDING] },
    { order: 'createdAsc' },
  );
  return items
    .map(toItemView)
    .map((item) => ({ ...item, expiresAt: requestExpiresAt(item.createdAt) }));
}

/**
 * GET /dealer/bookings: filters status, car and dates (any overlap with the range).
 * @param {string} dealerUserId
 * @param {{ status?: string, vehicleId?: string, from?: string, to?: string,
 *   page: number, pageSize: number }} options
 */
export async function listDealerBookings(dealerUserId, options) {
  const { status, vehicleId, from, to } = options;
  const result = await lists.listBookings(
    { dealerUserId, statuses: status ? [status] : undefined, vehicleId, from, to },
    { order: 'startDesc', page: options.page, pageSize: options.pageSize },
  );
  return page(result, options);
}
