/**
 * Reviews and dealer replies (PRD 5.12). One review per completed booking, within
 * 30 days of completion; the owning dealer replies once and may edit the reply.
 */
import { DOMAIN_EVENTS as E, REVIEW_STATES, reviewerName, reviewState } from '@autolink/shared';

import { withTransaction } from '../../db/tx.js';
import { conflict, forbidden, notFound } from '../../lib/AppError.js';
import { events } from '../../lib/events.js';
import { now } from '../../lib/time.js';
import { getPublicDealership } from '../dealerships/index.js';
import { getVehicleCards } from '../vehicles/index.js';
import * as repo from './reviews.repository.js';

/**
 * What everyone may see of a review: the reviewer as "First L.", no booking id.
 * @param {ReturnType<typeof repo.findReview> extends Promise<infer R> ? NonNullable<R> : never} review
 */
function toPublicReview({ customerFullName, bookingId: _booking, ...review }) {
  return { ...review, reviewerName: reviewerName(customerFullName) };
}

/** The dealer's and the reviewer's own view: the public one plus the booking. */
const toPrivateReview = (review) => ({ ...toPublicReview(review), bookingId: review.bookingId });

const pageOf = (result, { page, pageSize }, toView) => ({
  items: result.items.map(toView),
  page,
  pageSize,
  total: result.total,
});

const NOT_YET = 'You can review a trip once it is completed.';
const TOO_LATE = 'Reviews close 30 days after the trip ends.';

/**
 * POST /bookings/:id/review by the booking's customer.
 * @param {{ id: string }} user
 * @param {string} bookingId
 * @param {import('@autolink/shared').ReviewCreateInput} input
 */
export async function createReview(user, bookingId, input) {
  const reviewId = await withTransaction(async (client) => {
    const booking = await repo.lockBookingForReview(bookingId, client);
    if (!booking) throw notFound('This booking was not found.');
    if (booking.customerId !== user.id) throw forbidden();
    const existing = await repo.findReviewByBooking(bookingId, client);
    const state = reviewState({ ...booking, review: existing }, now());
    if (state === REVIEW_STATES.REVIEWED) {
      throw conflict('You have already reviewed this trip.', 'DUPLICATE');
    }
    if (state === REVIEW_STATES.NOT_COMPLETED) throw conflict(NOT_YET, 'REVIEW_NOT_ALLOWED');
    if (state === REVIEW_STATES.CLOSED) throw conflict(TOO_LATE, 'REVIEW_WINDOW_CLOSED');

    const id = await repo.insertReview(
      { ...input, bookingId, ...pick(booking, ['vehicleId', 'dealershipId', 'customerId']) },
      client,
    );
    await events.emit(E.REVIEW_CREATED, { reviewId: id }, client);
    return id;
  });
  return { review: toPrivateReview(await repo.findReview(reviewId)) };
}

const pick = (object, keys) => Object.fromEntries(keys.map((key) => [key, object[key]]));

/**
 * POST /reviews/:id/reply by the owning dealer. The first reply tells the
 * customer; edits do not notify again.
 * @param {{ id: string }} user
 * @param {string} reviewId
 * @param {{ reply: string }} input
 */
export async function replyToReview(user, reviewId, { reply }) {
  await withTransaction(async (client) => {
    const review = await repo.lockReviewForReply(reviewId, client);
    if (!review) throw notFound('This review was not found.');
    if (review.dealerUserId !== user.id) throw forbidden();
    await repo.updateReply(reviewId, reply, client);
    if (review.dealerReply === null) await events.emit(E.REVIEW_REPLIED, { reviewId }, client);
  });
  return { review: toPrivateReview(await repo.findReview(reviewId)) };
}

/**
 * The review of a booking for its customer or dealer (booking detail), or null.
 * @param {string} bookingId
 */
export async function getBookingReview(bookingId) {
  const review = await repo.findReviewByBooking(bookingId);
  return review ? toPrivateReview(review) : null;
}

/**
 * GET /vehicles/:id/reviews (live cars only).
 * @param {string} vehicleId
 * @param {{ page: number, pageSize: number }} paging
 */
export async function listVehicleReviews(vehicleId, paging) {
  const [car] = await getVehicleCards([vehicleId]);
  if (!car) throw notFound('This car is not available. It may have been removed.');
  return pageOf(await repo.listReviews({ vehicleId }, paging), paging, toPublicReview);
}

/**
 * GET /dealerships/:id/reviews with the dealership's rating summary.
 * @param {string} dealershipId
 * @param {{ page: number, pageSize: number }} paging
 */
export async function listDealershipReviews(dealershipId, paging) {
  await getPublicDealership(dealershipId);
  const [result, summary] = await Promise.all([
    repo.listReviews({ dealershipId }, paging),
    repo.findDealershipSummary({ dealershipId }),
  ]);
  return { ...pageOf(result, paging, toPublicReview), summary };
}

/**
 * GET /dealer/reviews: the dealer's reviews, filtered by car and score, with the
 * summary of all their reviews (unfiltered).
 * @param {string} dealerUserId
 * @param {{ vehicleId?: string, rating?: number, page: number, pageSize: number }} options
 */
export async function listDealerReviews(dealerUserId, options) {
  const { vehicleId, rating } = options;
  const [result, summary] = await Promise.all([
    repo.listReviews({ dealerUserId, vehicleId, rating }, options),
    repo.findDealershipSummary({ dealerUserId }),
  ]);
  return { ...pageOf(result, options, toPrivateReview), summary };
}
