/**
 * Search state lives in the URL (PRD 5.5): the same keys as GET /api/vehicles,
 * lists comma-separated, defaults left out so links stay short.
 */
import { DEFAULT_SEARCH_SORT, PAGINATION, vehicleSearchQuerySchema } from '@autolink/shared';

/** @typedef {import('@autolink/shared').VehicleSearchQuery} SearchState */

const LIST_KEYS = ['category', 'transmission', 'fuel', 'features'];
const DATE_KEYS = ['from', 'to'];
const MAX_REPAIRS = 6;

/** The first segment of each failing path; a bad date drops both dates. */
function badKeys(issues) {
  const keys = new Set(issues.map((issue) => String(issue.path[0] ?? '')));
  if (DATE_KEYS.some((key) => keys.has(key))) DATE_KEYS.forEach((key) => keys.add(key));
  return keys;
}

/**
 * Reads the URL into a valid search. Anything invalid (an old date, an unknown
 * category, a hand-edited value) is dropped rather than failing the page.
 * @param {URLSearchParams} params
 * @returns {SearchState}
 */
export function readSearch(params) {
  const raw = Object.fromEntries(params);
  for (let attempt = 0; attempt < MAX_REPAIRS; attempt += 1) {
    const result = vehicleSearchQuerySchema.safeParse(raw);
    if (result.success) return result.data;
    const keys = badKeys(result.error.issues);
    if (keys.size === 0 || keys.has('')) break;
    keys.forEach((key) => delete raw[key]);
  }
  return vehicleSearchQuerySchema.parse({});
}

/**
 * The URL query for a search, without defaults (sort, page 1, page size).
 * @param {Partial<SearchState>} state
 * @returns {URLSearchParams}
 */
export function searchToParams(state) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(state)) {
    if (value === undefined || value === null || value === '') continue;
    if (key === 'sort' && value === DEFAULT_SEARCH_SORT) continue;
    if (key === 'page' && value === 1) continue;
    if (key === 'pageSize' && value === PAGINATION.DEFAULT_PAGE_SIZE) continue;
    if (LIST_KEYS.includes(key)) {
      if (value.length > 0) params.set(key, value.join(','));
      continue;
    }
    params.set(key, String(value));
  }
  return params;
}

/**
 * How many filters (beyond city, dates and rental kind) are on, for the reset link.
 * @param {SearchState} state
 */
export function activeFilterCount(state) {
  const lists = LIST_KEYS.reduce((sum, key) => sum + (state[key]?.length ?? 0), 0);
  const singles = ['seatsMin', 'priceMin', 'priceMax', 'instantBook'].filter(
    (key) => state[key] !== undefined,
  ).length;
  return lists + singles;
}

/** The search without any filters: keeps where, when and how. @param {SearchState} state */
export function withoutFilters(state) {
  return {
    city: state.city,
    from: state.from,
    to: state.to,
    driver: state.driver,
    sort: state.sort,
  };
}

/**
 * The broadest search: every city and any dates, keeping only the rental kind and sort.
 * @param {SearchState} state
 */
export function withoutCityOrDates(state) {
  return { driver: state.driver, sort: state.sort };
}

/**
 * What the "no cars match" reset can do: clear the filters when any are on, else widen
 * the city and dates when either is set, else nothing (bug B25: the button used to say
 * "Clear filters" and do nothing when the city or dates were the reason).
 * @param {SearchState} state
 * @returns {'filters' | 'search' | null}
 */
export function emptyResultsReset(state) {
  if (activeFilterCount(state) > 0) return 'filters';
  if (state.city || state.from || state.to) return 'search';
  return null;
}
