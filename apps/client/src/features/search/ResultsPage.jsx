import { formatRange, PAGINATION, RENTAL_KINDS } from '@autolink/shared';
import { SearchX } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';

import { Button, EmptyState, Pagination, Select } from '../../components/ui/index.js';
import { cn } from '../../lib/cn.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { useCompare } from '../compare/CompareContext.jsx';
import { CompareTray } from '../compare/CompareTray.jsx';
import { CarGrid } from './CarGrid.jsx';
import { FilterBar } from './FilterBar.jsx';
import { SearchPanel } from './SearchPanel.jsx';
import {
  emptyResultsReset,
  readSearch,
  searchToParams,
  withoutCityOrDates,
  withoutFilters,
} from './searchParams.js';
import { useVehicleSearch } from './useCatalogue.js';

const SORT_OPTIONS = [
  { value: 'recommended', label: 'Recommended' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'rating', label: 'Top rated' },
  { value: 'newest', label: 'Newest' },
];

/** "Lahore · 20 to 27 Dec · Self-drive" */
function summaryOf(state) {
  return [
    state.city ?? 'All cities',
    state.from && state.to ? formatRange(state.from, state.to) : 'Any dates',
    state.driver === RENTAL_KINDS.WITH_DRIVER ? 'With driver' : 'Self-drive',
  ].join(' · ');
}

/** The empty state's way out, matching what made the results empty. */
const RESETS = {
  filters: { label: 'Clear filters', next: withoutFilters, hint: () => 'Try fewer filters.' },
  search: { label: 'Show all cars', next: withoutCityOrDates, hint: searchHint },
};

/** Why a search with no filters found nothing: the city, the dates, or both. */
function searchHint(state) {
  const dates = Boolean(state.from && state.to);
  if (state.city && dates) {
    return `No cars are free in ${state.city} on those dates. Try other dates or another city.`;
  }
  if (state.city) return `No cars are listed in ${state.city} yet. Try another city.`;
  return 'No cars are free on those dates. Try other dates.';
}

/** "24 cars" / "1 car" */
const countLabel = (total) => `${total} ${total === 1 ? 'car' : 'cars'}`;

/** Search results (DESIGN_SYSTEM 8.2). Every choice lives in the URL. */
export function ResultsPage() {
  const [params, setParams] = useSearchParams();
  const state = readSearch(params);
  const search = useVehicleSearch(state);
  const [editing, setEditing] = useState(false);
  useDocumentTitle(state.city ? `Cars in ${state.city}` : 'Cars');

  const go = (next) => setParams(searchToParams(next));
  /** A change to the search or a filter starts again at page 1. */
  const update = (patch) => go({ ...state, ...patch, page: 1 });
  const clearFilters = () => go(withoutFilters(state));
  const reset = RESETS[emptyResultsReset(state)];

  const total = search.data?.total ?? 0;
  const pageCount = Math.ceil(total / (search.data?.pageSize ?? PAGINATION.DEFAULT_PAGE_SIZE));
  const tripQuery = searchToParams({
    from: state.from,
    to: state.to,
    driver: state.driver,
  }).toString();

  const comparing = useCompare().picks.length > 0;
  return (
    <div
      className={cn(
        'mx-auto flex w-full max-w-content flex-col gap-6 px-5 py-8 md:px-8 md:py-12',
        // Room for the compare tray so it never covers the last cards or the pages.
        comparing && 'pb-48 md:pb-32',
      )}
    >
      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-2">
            <h1 className="heading text-h1-sm md:text-h1">Find a car</h1>
            <p className="text-fg-muted" data-testid="results-summary">
              {summaryOf(state)}
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={() => setEditing((was) => !was)}
            aria-expanded={editing}
            data-testid="results-edit-search"
          >
            {editing ? 'Close search' : 'Edit search'}
          </Button>
        </div>
        {editing && (
          <SearchPanel
            initial={state}
            onSubmit={(next) => {
              update(next);
              setEditing(false);
            }}
          />
        )}
      </header>

      <FilterBar state={state} update={update} onClear={clearFilters} />

      <div className="flex flex-wrap items-end justify-between gap-4 border-t border-hairline pt-6">
        <p className="text-sm font-semibold" aria-live="polite" data-testid="results-count">
          {search.isPending ? 'Searching…' : countLabel(total)}
        </p>
        <Select
          label="Sort by"
          name="sort"
          id="results-sort"
          data-testid="results-sort"
          className="w-56"
          options={SORT_OPTIONS}
          value={state.sort}
          onChange={(event) => update({ sort: event.target.value })}
        />
      </div>

      <CarGrid
        query={search}
        pageSize={PAGINATION.DEFAULT_PAGE_SIZE}
        testId="results-grid"
        linkSearch={tripQuery}
        compare
        priorityFirst
        empty={
          <EmptyState
            icon={SearchX}
            title="No cars match"
            description={reset ? reset.hint(state) : 'No cars are listed yet. Check back soon.'}
            data-testid="results-empty"
            action={
              reset && (
                <Button onClick={() => go(reset.next(state))} data-testid="results-reset">
                  {reset.label}
                </Button>
              )
            }
          />
        }
      />

      <Pagination
        page={state.page}
        pageCount={pageCount}
        onChange={(page) => {
          go({ ...state, page });
          window.scrollTo({ top: 0 });
        }}
        testIdPrefix="results-page"
        className="justify-center"
      />
      <CompareTray />
    </div>
  );
}
