import { formatDate, formatDays, formatPKR, vehicleTitle } from '@autolink/shared';
import { Car } from 'lucide-react';
import { Link } from 'react-router';

import { StatusBadge } from '../../components/ui/index.js';

/** @param {{ urls: Record<number, string> | null }} props */
function Thumb({ urls }) {
  return urls ? (
    <img
      src={urls[400]}
      alt=""
      loading="lazy"
      className="aspect-4/3 w-28 shrink-0 rounded-sm bg-surface-2 object-cover md:w-36"
    />
  ) : (
    <span
      aria-hidden="true"
      className="flex aspect-4/3 w-28 shrink-0 items-center justify-center rounded-sm bg-surface-2 text-fg-subtle md:w-36"
    >
      <Car className="size-6" />
    </span>
  );
}

/**
 * One booking in My Bookings: the whole card links to its detail page.
 * @param {{ booking: Record<string, any> }} props
 */
export function BookingCard({ booking }) {
  return (
    <li>
      <Link
        to={`/bookings/${booking.id}`}
        className="flex gap-4 rounded-md border border-hairline bg-surface-1 p-4 hover:bg-surface-2"
        data-testid={`booking-card-${booking.id}`}
      >
        <Thumb urls={booking.vehicle.coverUrls} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={booking.status} />
            <span className="text-meta text-fg-muted tabular">{booking.reference}</span>
          </div>
          <h2 className="truncate font-bold">{vehicleTitle(booking.vehicle)}</h2>
          <p className="truncate text-sm text-fg-muted">{booking.dealership.businessName}</p>
          <p className="text-sm">
            {formatDate(booking.startDate)} to {formatDate(booking.endDate)} ·{' '}
            {formatDays(booking.days)}
          </p>
        </div>
        <p className="hidden shrink-0 self-center font-bold tabular sm:block">
          {formatPKR(booking.total)}
        </p>
      </Link>
    </li>
  );
}
