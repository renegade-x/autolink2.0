import { formatDays, formatPKR } from '@autolink/shared';

import { Button } from '../../components/ui/index.js';
import { useQuote } from '../search/useCatalogue.js';
import { tripWithDriver } from './BookingCard.jsx';

/** Jumps to the booking card; no smooth scroll when the user asks for less motion. */
function showBookingCard() {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const card = document.getElementById('booking-card');
  card?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  card?.querySelector('button')?.focus({ preventScroll: true });
}

/**
 * Below `lg` the booking card sits in the page flow; this bar keeps the price and
 * the way to it on screen (PRD 5.6: bottom bar on mobile). `data-bottom-nav` lifts
 * toasts above it.
 * @param {{ vehicle: Record<string, any>, trip: { from?: string, to?: string, driver?: string } }} props
 */
export function MobileBookBar({ vehicle, trip }) {
  const withDriver = tripWithDriver(vehicle.driverOption, trip.driver);
  const quote = useQuote({ vehicleId: vehicle.id, from: trip.from, to: trip.to, withDriver });
  const total = trip.from && trip.to ? quote.data?.quote : null;
  return (
    <div
      data-bottom-nav
      className="fixed inset-x-0 bottom-0 z-(--z-sticky) flex items-center justify-between gap-4 border-t border-hairline bg-surface-1 px-5 py-3 lg:hidden"
      data-testid="book-bar"
    >
      <p className="flex flex-col leading-tight">
        <span className="font-bold tabular">
          {formatPKR(total ? total.total : vehicle.pricePerDay)}
        </span>
        <span className="text-meta text-fg-muted">
          {total ? `total for ${formatDays(total.days)}` : 'per day'}
        </span>
      </p>
      <Button onClick={showBookingCard} data-testid="book-bar-open">
        {total ? 'Review and book' : 'Choose dates'}
      </Button>
    </div>
  );
}
