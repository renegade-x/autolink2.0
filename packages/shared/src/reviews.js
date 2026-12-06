/**
 * Review rules (PRD 5.12, 6): who may review a trip, until when, and how a
 * reviewer is named in public.
 */
import { addDays } from 'date-fns';

import { BOOKING_STATUSES, LIMITS } from './constants.js';

/** The four aspect scores, in display order, with their labels. */
export const REVIEW_ASPECTS = Object.freeze([
  Object.freeze({ key: 'cleanliness', label: 'Cleanliness' }),
  Object.freeze({ key: 'condition', label: 'Condition' }),
  Object.freeze({ key: 'communication', label: 'Communication' }),
  Object.freeze({ key: 'value', label: 'Value' }),
]);

/** What a booking allows about reviews. */
export const REVIEW_STATES = Object.freeze({
  /** Not completed (yet, or never). */
  NOT_COMPLETED: 'not_completed',
  /** Completed, no review, window open. */
  OPEN: 'open',
  /** Completed, no review, more than 30 days ago. */
  CLOSED: 'closed',
  /** Already reviewed (one review per booking). */
  REVIEWED: 'reviewed',
});

/**
 * Last instant a completed trip can be reviewed: 30 days after it was completed.
 * @param {string | Date} completedAt
 * @returns {Date}
 */
export function reviewDeadline(completedAt) {
  return addDays(new Date(completedAt), LIMITS.REVIEW_WINDOW_DAYS);
}

/**
 * Where a booking stands on reviews.
 * @param {{ status: string, completedAt?: string | Date | null, review?: object | null }} booking
 * @param {Date} [now]
 * @returns {string} one of REVIEW_STATES
 */
export function reviewState({ status, completedAt, review }, now = new Date()) {
  if (review) return REVIEW_STATES.REVIEWED;
  if (status !== BOOKING_STATUSES.COMPLETED || !completedAt) return REVIEW_STATES.NOT_COMPLETED;
  return now.getTime() <= reviewDeadline(completedAt).getTime()
    ? REVIEW_STATES.OPEN
    : REVIEW_STATES.CLOSED;
}

/**
 * How a reviewer appears in public: first name and last initial ("Ayesha M.").
 * @param {string} fullName
 */
export function reviewerName(fullName) {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts.at(-1)[0].toUpperCase()}.`;
}
