import {
  cancellationDeadline,
  DRIVER_OPTIONS,
  formatDateTime,
  formatPKR,
  RENTAL_KINDS,
} from '@autolink/shared';

import {
  Button,
  FormAlert,
  PriceBreakdown,
  SegmentedControl,
  Skeleton,
} from '../../components/ui/index.js';
import { errorMessage } from '../../lib/api.js';
import { DatesField } from '../search/DatesField.jsx';
import { searchToParams } from '../search/searchParams.js';
import { useQuote } from '../search/useCatalogue.js';

const RENTAL_OPTIONS = [
  { value: RENTAL_KINDS.SELF_DRIVE, label: 'Self-drive' },
  { value: RENTAL_KINDS.WITH_DRIVER, label: 'With driver' },
];

/**
 * Whether the trip is priced with a driver: the customer's choice when the car
 * offers both, otherwise what the car offers.
 */
export function tripWithDriver(driverOption, driver) {
  if (driverOption === DRIVER_OPTIONS.BOTH) return driver === RENTAL_KINDS.WITH_DRIVER;
  return driverOption === DRIVER_OPTIONS.DRIVER;
}

/** The quote area: prompt, loading, error, unavailable or the breakdown. */
function QuoteArea({ trip, quote }) {
  if (!trip.from || !trip.to) {
    return <p className="text-sm text-fg-muted">Pick your dates to see the trip total.</p>;
  }
  if (quote.isPending) {
    return (
      <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading price">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-6 w-full" />
      </div>
    );
  }
  if (quote.isError) {
    return <FormAlert message={errorMessage(quote.error)} testId="book-quote-error" />;
  }
  return (
    <div className="flex flex-col gap-4">
      {!quote.data.available && (
        <FormAlert
          message="These dates are not free. Pick other dates."
          testId="book-unavailable"
        />
      )}
      <PriceBreakdown quote={quote.data.quote} testIdPrefix="book-price" />
      <p className="text-meta text-fg-muted" data-testid="book-cancellation">
        Free cancellation until {formatDateTime(cancellationDeadline(trip.from))}.
      </p>
    </div>
  );
}

/**
 * The sticky booking card (DESIGN_SYSTEM 2.3 item 4: rosso top edge). The server
 * quote is the price shown; booking itself opens in Phase 9 at /book/:vehicleId.
 * @param {{ vehicle: Record<string, any>, trip: { from?: string, to?: string, driver?: string },
 *   onTripChange: (patch: Record<string, any>) => void,
 *   unavailable: { from: string, to: string }[] }} props
 */
export function BookingCard({ vehicle, trip, onTripChange, unavailable }) {
  const withDriver = tripWithDriver(vehicle.driverOption, trip.driver);
  const quote = useQuote({ vehicleId: vehicle.id, from: trip.from, to: trip.to, withDriver });
  const ready = Boolean(trip.from && trip.to && quote.data?.available && !quote.isPlaceholderData);
  const bookQuery = searchToParams({
    from: trip.from,
    to: trip.to,
    driver: withDriver ? RENTAL_KINDS.WITH_DRIVER : RENTAL_KINDS.SELF_DRIVE,
  });

  return (
    <aside
      id="booking-card"
      aria-label="Book this car"
      className="flex scroll-mt-24 flex-col gap-5 rounded-md border border-hairline border-t-3 border-t-rosso bg-surface-1 p-6"
      data-testid="book-card"
    >
      <p className="flex items-baseline gap-2">
        <span className="text-h2-sm font-bold tabular">{formatPKR(vehicle.pricePerDay)}</span>
        <span className="text-sm text-fg-muted">per day</span>
      </p>
      {vehicle.driverOption === DRIVER_OPTIONS.BOTH && (
        <SegmentedControl
          label="Rental"
          name="book-driver"
          options={RENTAL_OPTIONS}
          value={withDriver ? RENTAL_KINDS.WITH_DRIVER : RENTAL_KINDS.SELF_DRIVE}
          onChange={(driver) => onTripChange({ driver })}
        />
      )}
      {vehicle.driverOption === DRIVER_OPTIONS.DRIVER && (
        <p className="text-sm text-fg-muted">This car comes with a driver.</p>
      )}
      <DatesField
        value={{ from: trip.from, to: trip.to }}
        onChange={(dates) => onTripChange(dates)}
        idPrefix="book"
        unavailable={unavailable}
        emptyLabel="Add dates"
        align="end"
      />
      <QuoteArea trip={trip} quote={quote} />
      <Button
        to={ready ? `/book/${vehicle.id}?${bookQuery}` : undefined}
        disabled={!ready}
        fullWidth
        data-testid="book-submit"
      >
        {vehicle.instantBook ? 'Book now' : 'Request to book'}
      </Button>
      {!vehicle.instantBook && (
        <p className="text-meta text-fg-muted">The dealership answers within 24 hours.</p>
      )}
    </aside>
  );
}
