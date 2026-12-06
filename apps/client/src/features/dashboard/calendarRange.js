/**
 * Fleet calendar windows and bar placement. Weeks run Monday to Sunday.
 */
import { addDaysToDate, monthRange } from '@autolink/shared';
import { getISODay, parseISO } from 'date-fns';

export const CALENDAR_VIEWS = Object.freeze({ WEEK: 'week', MONTH: 'month' });

/** Monday of the week holding `date`. @param {string} date */
export function weekStart(date) {
  return addDaysToDate(date, 1 - getISODay(parseISO(date)));
}

/**
 * The window a view shows around `anchor`.
 * @param {'week' | 'month'} view
 * @param {string} anchor any date inside the window
 * @returns {{ from: string, to: string }}
 */
export function calendarWindow(view, anchor) {
  if (view === CALENDAR_VIEWS.MONTH) return monthRange(anchor);
  const from = weekStart(anchor);
  return { from, to: addDaysToDate(from, 6) };
}

/**
 * The anchor of the window before (-1) or after (1).
 * @param {'week' | 'month'} view
 * @param {string} anchor
 * @param {-1 | 1} step
 */
export function shiftWindow(view, anchor, step) {
  if (view === CALENDAR_VIEWS.MONTH) return monthRange(anchor, step).from;
  return addDaysToDate(weekStart(anchor), 7 * step);
}

/**
 * Grid columns for a bar inside the window's days (1-based, end exclusive), and
 * whether it runs past either edge.
 * @param {{ startDate: string, endDate: string }} bar
 * @param {string[]} days the window, oldest first
 */
export function barColumns(bar, days) {
  const first = days[0];
  const last = days[days.length - 1];
  const start = bar.startDate < first ? 0 : days.indexOf(bar.startDate);
  const end = bar.endDate > last ? days.length - 1 : days.indexOf(bar.endDate);
  return {
    start: start + 1,
    end: end + 2,
    clippedStart: bar.startDate < first,
    clippedEnd: bar.endDate > last,
  };
}

/**
 * Days in [a, b] (either order) as a sorted inclusive range.
 * @param {string} a
 * @param {string} b
 */
export const orderedRange = (a, b) => (a <= b ? { from: a, to: b } : { from: b, to: a });

/** Whether any of the row's bars covers a day in [from, to]. */
export function rangeIsFree(bars, from, to) {
  return !bars.some((bar) => bar.startDate <= to && from <= bar.endDate);
}
