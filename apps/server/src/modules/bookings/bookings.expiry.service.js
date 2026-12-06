/**
 * Request expiry (PRD 5.8, ARCHITECTURE 5): unanswered requests expire 24 hours
 * after they were made; a warning event fires 2 hours before. Run by the job.
 */
import { BOOKING_RULES, DOMAIN_EVENTS } from '@autolink/shared';

import { withTransaction } from '../../db/tx.js';
import { events } from '../../lib/events.js';
import { now } from '../../lib/time.js';
import { findPendingIdsCreatedBetween } from './bookings.lists.repository.js';
import { expireRequest } from './bookings.status.service.js';

const HOUR_MS = 60 * 60 * 1000;

/**
 * Expires every request older than 24 hours.
 * @returns {Promise<number>} how many were expired by this call
 */
export async function expireOverdueRequests() {
  const cutoff = new Date(now().getTime() - BOOKING_RULES.REQUEST_EXPIRY_HOURS * HOUR_MS);
  let expired = 0;
  for (const id of await findPendingIdsCreatedBetween(cutoff)) {
    if (await expireRequest(id)) expired += 1;
  }
  return expired;
}

/**
 * Emits booking.expiring for requests that crossed the warning age (22 h) within
 * the last `windowMs`, so a job running every `windowMs` warns each one once.
 * @param {number} windowMs
 * @returns {Promise<number>} how many warnings were emitted
 */
export async function warnExpiringRequests(windowMs) {
  const warnAgeMs =
    (BOOKING_RULES.REQUEST_EXPIRY_HOURS - BOOKING_RULES.EXPIRY_WARNING_HOURS) * HOUR_MS;
  const newest = new Date(now().getTime() - warnAgeMs);
  const oldest = new Date(newest.getTime() - windowMs);
  const ids = await findPendingIdsCreatedBetween(newest, oldest);
  for (const bookingId of ids) {
    await withTransaction((client) =>
      events.emit(DOMAIN_EVENTS.BOOKING_EXPIRING, { bookingId }, client),
    );
  }
  return ids.length;
}
