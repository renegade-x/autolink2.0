import { BOOKING_TABS, BOOKING_TAB_VALUES } from '@autolink/shared';
import { CalendarDays } from 'lucide-react';

import {
  Button,
  EmptyState,
  ErrorState,
  LoadingRegion,
  PageHeader,
  Pagination,
  Skeleton,
  Tabs,
} from '../../components/ui/index.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { pageFromParam, useUrlParams } from '../../lib/useUrlParams.js';
import { BookingCard } from './BookingCard.jsx';
import { useMyBookings } from './useBookings.js';

const TABS = [
  { id: BOOKING_TABS.UPCOMING, label: 'Upcoming' },
  { id: BOOKING_TABS.ACTIVE, label: 'Active' },
  { id: BOOKING_TABS.PAST, label: 'Past' },
  { id: BOOKING_TABS.CANCELLED, label: 'Cancelled' },
];

/** Empty-state copy per tab. */
const EMPTY = {
  [BOOKING_TABS.UPCOMING]: 'Requests and confirmed trips you have not started appear here.',
  [BOOKING_TABS.ACTIVE]: 'A trip shows here from pickup until you return the car.',
  [BOOKING_TABS.PAST]: 'Finished trips appear here.',
  [BOOKING_TABS.CANCELLED]: 'Declined, cancelled and expired bookings appear here.',
};

function ListBody({ list, tab }) {
  if (list.isPending) {
    return (
      <LoadingRegion label="Loading bookings" className="flex flex-col gap-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-28 w-full" />
        ))}
      </LoadingRegion>
    );
  }
  if (list.isError) return <ErrorState onRetry={list.refetch} testId="my-bookings-error" />;
  if (list.data.total === 0) {
    return (
      <EmptyState
        icon={CalendarDays}
        title="Nothing here yet"
        description={EMPTY[tab]}
        action={
          tab === BOOKING_TABS.UPCOMING ? (
            <Button to="/cars" data-testid="my-bookings-browse">
              Find a car
            </Button>
          ) : undefined
        }
        data-testid="my-bookings-empty"
      />
    );
  }
  return (
    <ul className="flex flex-col gap-3" data-testid="my-bookings-list">
      {list.data.items.map((booking) => (
        <BookingCard key={booking.id} booking={booking} />
      ))}
    </ul>
  );
}

/** My Bookings (PRD 5.10): tabs by status; tab and page live in the URL. */
export function MyBookingsPage() {
  useDocumentTitle('My bookings');
  const [params, update] = useUrlParams();
  const tab = BOOKING_TAB_VALUES.includes(params.get('tab'))
    ? params.get('tab')
    : BOOKING_TABS.UPCOMING;
  const page = pageFromParam(params.get('page'));
  const list = useMyBookings(tab, page);
  const pageCount = list.data ? Math.ceil(list.data.total / list.data.pageSize) : 0;

  return (
    <div className="mx-auto flex w-full max-w-content flex-col gap-8 px-5 py-8 md:px-8 md:py-12">
      <PageHeader title="My bookings" />
      <Tabs
        label="Bookings by status"
        tabs={TABS}
        value={tab}
        onChange={(id) => update({ tab: id === BOOKING_TABS.UPCOMING ? null : id, page: null })}
        testIdPrefix="my-bookings-tab"
      >
        <div className="flex flex-col gap-6">
          <ListBody list={list} tab={tab} />
          {pageCount > 1 && (
            <Pagination
              page={page}
              pageCount={pageCount}
              onChange={(next) => update({ page: next === 1 ? null : next })}
              testIdPrefix="my-bookings-page"
              className="self-center"
            />
          )}
        </div>
      </Tabs>
    </div>
  );
}
