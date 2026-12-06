/**
 * Dealer dashboard (PRD 5.11): Overview, fleet calendar and earnings.
 */
import {
  ALERT_KINDS,
  BOOKING_RULES,
  BOOKING_STATUSES,
  CALENDAR_BAR_KINDS,
  DASHBOARD,
  datesBetween,
  monthRange,
  monthsBetween,
  PAYMENT_METHOD_VALUES,
  percentChange,
  requestExpiresAt,
  utilisationPct,
} from '@autolink/shared';

import { now, today } from '../../lib/time.js';
import { getDealershipForOwner } from '../dealerships/index.js';
import * as repo from './dealer.repository.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/**
 * Fleet utilisation for a window: per car and in total.
 * @param {string} dealershipId
 * @param {{ from: string, to: string }} range
 */
export async function fleetUtilisation(dealershipId, { from, to }) {
  const rows = await repo.findUtilisation(dealershipId, from, to);
  const bookedDays = rows.reduce((sum, r) => sum + r.bookedDays, 0);
  const availableDays = rows.reduce((sum, r) => sum + r.availableDays, 0);
  return {
    bookedDays,
    availableDays,
    pct: utilisationPct(bookedDays, availableDays),
    byVehicle: new Map(
      rows.map((r) => [r.vehicleId, utilisationPct(r.bookedDays, r.availableDays)]),
    ),
  };
}

/** Earnings totals for each month of a range, zero months included. */
async function monthlyEarnings(dealershipId, from, to) {
  const found = new Map(
    (await repo.findEarningsByMonth(dealershipId, from, to)).map((m) => [m.month, m]),
  );
  return monthsBetween(from, to).map((month) => ({
    month,
    total: found.get(month)?.total ?? 0,
    trips: found.get(month)?.trips ?? 0,
  }));
}

/** Requests near expiry, cars without photos and new low ratings. */
async function findAlerts(dealershipId) {
  const warnAfterMs =
    (BOOKING_RULES.REQUEST_EXPIRY_HOURS - BOOKING_RULES.EXPIRY_WARNING_HOURS) * HOUR_MS;
  const since = new Date(now().getTime() - DASHBOARD.LOW_RATING_RECENT_DAYS * DAY_MS);
  const [expiring, noPhotos, lowRatings] = await Promise.all([
    repo.findExpiringRequests(dealershipId, new Date(now().getTime() - warnAfterMs)),
    repo.findCarsWithoutPhotos(dealershipId),
    repo.findLowRatings(dealershipId, DASHBOARD.LOW_RATING_MAX, since),
  ]);
  return [
    ...expiring.map((r) => ({
      kind: ALERT_KINDS.REQUEST_EXPIRING,
      ...r,
      expiresAt: requestExpiresAt(r.createdAt),
    })),
    ...lowRatings.map((r) => ({ kind: ALERT_KINDS.LOW_RATING, ...r })),
    ...noPhotos.map((r) => ({ kind: ALERT_KINDS.NO_PHOTOS, ...r })),
  ];
}

/**
 * Overview: stat cards, today's agenda and alerts.
 * @param {string} userId
 */
export async function getOverview(userId) {
  const { id } = await getDealershipForOwner(userId);
  const day = today();
  const thisMonth = monthRange(day);
  const lastMonth = monthRange(day, -1);
  const [counts, utilisation, earnings, rating, agenda, alerts] = await Promise.all([
    repo.findTodayCounts(id, day),
    fleetUtilisation(id, thisMonth),
    monthlyEarnings(id, lastMonth.from, thisMonth.to),
    repo.findRating(id),
    repo.findAgenda(id, day),
    findAlerts(id),
  ]);
  const [previous, current] = earnings.map((m) => m.total);
  return {
    today: day,
    stats: {
      pendingRequests: counts.pending,
      pickupsToday: counts.pickups,
      returnsToday: counts.returns,
      utilisation: {
        pct: utilisation.pct,
        bookedDays: utilisation.bookedDays,
        availableDays: utilisation.availableDays,
      },
      earnings: {
        thisMonth: current,
        lastMonth: previous,
        changePct: percentChange(current, previous),
      },
      rating,
    },
    agenda,
    alerts,
  };
}

/**
 * Fleet calendar: a row per car and bars for bookings and blackouts in [from, to].
 * @param {string} userId
 * @param {{ from: string, to: string }} range
 */
export async function getCalendar(userId, { from, to }) {
  const { id } = await getDealershipForOwner(userId);
  const [vehicles, bookings, blocks] = await Promise.all([
    repo.findCalendarVehicles(id),
    repo.findCalendarBookings(id, from, to),
    repo.findCalendarBlocks(id, from, to),
  ]);
  const bars = [
    ...bookings.map((b) => ({
      ...b,
      kind:
        b.status === BOOKING_STATUSES.PENDING
          ? CALENDAR_BAR_KINDS.PENDING
          : CALENDAR_BAR_KINDS.BOOKED,
    })),
    ...blocks.map((k) => ({ ...k, kind: CALENDAR_BAR_KINDS.BLACKOUT })),
  ];
  return { from, to, days: datesBetween(from, to), today: today(), vehicles, bars };
}

/**
 * Earnings for [from, to]: monthly totals, by car and by payment method.
 * @param {string} userId
 * @param {{ from: string, to: string }} range
 */
export async function getEarnings(userId, { from, to }) {
  const { id } = await getDealershipForOwner(userId);
  const [months, byVehicle, methods] = await Promise.all([
    monthlyEarnings(id, from, to),
    repo.findEarningsByVehicle(id, from, to),
    repo.findEarningsByMethod(id, from, to),
  ]);
  const byMethod = Object.fromEntries(PAYMENT_METHOD_VALUES.map((m) => [m, methods[m] ?? 0]));
  return {
    from,
    to,
    total: months.reduce((sum, m) => sum + m.total, 0),
    trips: months.reduce((sum, m) => sum + m.trips, 0),
    months,
    byVehicle,
    byMethod,
  };
}

/**
 * Completed trips in [from, to], one line each, for the CSV download.
 * @param {string} userId
 * @param {{ from: string, to: string }} range
 */
export async function getEarningLines(userId, { from, to }) {
  const { id } = await getDealershipForOwner(userId);
  return repo.findEarningLines(id, from, to);
}
