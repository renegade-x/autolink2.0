import { BOOKING_STATUS_VALUES, isoDateSchema, PAGINATION, vehicleTitle } from '@autolink/shared';
import { CalendarDays } from 'lucide-react';

import {
  Button,
  EmptyState,
  ErrorState,
  Input,
  LoadingRegion,
  PageHeader,
  Pagination,
  Select,
  Skeleton,
  statusLabel,
} from '../../components/ui/index.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { pageFromParam, useUrlParams } from '../../lib/useUrlParams.js';
import { useFleet } from '../fleet/useFleet.js';
import { DealerBookingsTable } from './DealerBookingsTable.jsx';
import { useDealerBookings } from './useBookings.js';

const PAGE_SIZE = 20;
const STATUS_OPTIONS = BOOKING_STATUS_VALUES.map((value) => ({
  value,
  label: statusLabel(value),
}));
const validDate = (value) => (isoDateSchema.safeParse(value).success ? value : '');

/** Filters from the URL; an end date before the start is reported, not sent. */
function readFilters(params) {
  const status = BOOKING_STATUS_VALUES.includes(params.get('status')) ? params.get('status') : '';
  const from = validDate(params.get('from'));
  const to = validDate(params.get('to'));
  const badRange = Boolean(from && to && to < from);
  return { status, vehicleId: params.get('vehicleId') ?? '', from, to, badRange };
}

function Filters({ filters, update }) {
  // The dealer's cars for the car filter: one page at the largest size is plenty here.
  const fleet = useFleet({ page: 1, pageSize: PAGINATION.MAX_PAGE_SIZE });
  const cars = (fleet.data?.items ?? []).map((v) => ({ value: v.id, label: vehicleTitle(v) }));
  const set = (key) => (event) => update({ [key]: event.target.value, page: null });
  const any = filters.status || filters.vehicleId || filters.from || filters.to;
  return (
    <div
      className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-5"
      data-testid="dealer-bookings-filters"
    >
      <Select
        id="filter-status"
        name="status"
        label="Status"
        placeholder="All statuses"
        options={STATUS_OPTIONS}
        value={filters.status}
        onChange={set('status')}
        data-testid="dealer-bookings-status"
      />
      <Select
        id="filter-car"
        name="vehicleId"
        label="Car"
        placeholder="All cars"
        options={cars}
        value={filters.vehicleId}
        onChange={set('vehicleId')}
        data-testid="dealer-bookings-car"
      />
      <Input
        id="filter-from"
        name="from"
        type="date"
        label="From"
        value={filters.from}
        onChange={set('from')}
        data-testid="dealer-bookings-from"
      />
      <Input
        id="filter-to"
        name="to"
        type="date"
        label="To"
        value={filters.to}
        onChange={set('to')}
        data-testid="dealer-bookings-to"
        error={filters.badRange ? 'Pick a date on or after the first one.' : undefined}
      />
      {any && (
        <Button
          variant="ghost"
          data-testid="dealer-bookings-clear"
          onClick={() =>
            update({ status: null, vehicleId: null, from: null, to: null, page: null })
          }
        >
          Clear filters
        </Button>
      )}
    </div>
  );
}

function TableBody({ list, filtered }) {
  if (list.isPending) {
    return (
      <LoadingRegion label="Loading bookings" className="flex flex-col gap-3">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-14 w-full" />
        ))}
      </LoadingRegion>
    );
  }
  if (list.isError) return <ErrorState onRetry={list.refetch} testId="dealer-bookings-error" />;
  if (list.data.total === 0) {
    return (
      <EmptyState
        icon={CalendarDays}
        title={filtered ? 'No bookings match' : 'No bookings yet'}
        description={
          filtered
            ? 'Try another status, car or date range.'
            : 'Confirmed, active and past bookings for your cars appear here.'
        }
        data-testid="dealer-bookings-empty"
      />
    );
  }
  return <DealerBookingsTable bookings={list.data.items} />;
}

/** Dashboard Bookings (PRD 5.11): every booking for the dealer's cars, filtered. */
export function DealerBookingsPage() {
  useDocumentTitle('Bookings');
  const [params, update] = useUrlParams();
  const filters = readFilters(params);
  const page = pageFromParam(params.get('page'));
  const { badRange, ...query } = filters;
  const list = useDealerBookings({
    ...query,
    ...(badRange && { from: '', to: '' }),
    page,
    pageSize: PAGE_SIZE,
  });
  const pageCount = list.data ? Math.ceil(list.data.total / PAGE_SIZE) : 0;
  const filtered = Boolean(query.status || query.vehicleId || query.from || query.to);

  return (
    <div
      className="flex flex-col gap-8 px-5 py-8 md:px-8 md:py-10"
      data-testid="dealer-bookings-page"
    >
      <PageHeader eyebrow="Dealer dashboard" title="Bookings" />
      <Filters filters={filters} update={update} />
      <TableBody list={list} filtered={filtered} />
      {pageCount > 1 && (
        <Pagination
          page={page}
          pageCount={pageCount}
          onChange={(next) => update({ page: next === 1 ? null : next })}
          testIdPrefix="dealer-bookings-page"
          className="self-center"
        />
      )}
    </div>
  );
}
