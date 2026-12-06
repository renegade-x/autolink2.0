import { ACTORS, formatDate, vehicleTitle } from '@autolink/shared';
import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router';

import {
  Button,
  ErrorState,
  LoadingRegion,
  Skeleton,
  StatusBadge,
  StatusTimeline,
} from '../../components/ui/index.js';
import { isApiError } from '../../lib/api.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { NotFoundPage } from '../../pages/NotFoundPage.jsx';
import { TripSummary } from '../checkout/TripSummary.jsx';
import { BookingReview } from '../reviews/BookingReview.jsx';
import { BookingActions } from './BookingActions.jsx';
import { BookingFacts } from './BookingFacts.jsx';
import { useBooking } from './useBookings.js';

/** @param {{ booking: Record<string, any>, viewer: 'customer' | 'dealer' }} props */
function Header({ booking, viewer }) {
  return (
    <header className="flex flex-col gap-3">
      <p className="flex flex-wrap items-center gap-3 text-sm">
        <span>
          Reference{' '}
          <strong className="tabular" data-testid="booking-reference">
            {booking.reference}
          </strong>
        </span>
        <StatusBadge status={booking.status} data-testid="booking-status" />
      </p>
      <h1 className="heading text-h1-sm md:text-h1" data-testid="booking-title">
        {vehicleTitle(booking.vehicle)}
      </h1>
      <p className="text-fg-muted">
        {formatDate(booking.startDate, 'long')} to {formatDate(booking.endDate, 'long')}
        {viewer === ACTORS.DEALER && ` · ${booking.customer.fullName}`}
      </p>
    </header>
  );
}

/** @param {{ booking: Record<string, any>, viewer: 'customer' | 'dealer' }} props */
function Body({ booking, viewer }) {
  return (
    <div className="grid items-start gap-10 lg:grid-cols-3">
      <div className="flex flex-col gap-8 lg:col-span-2">
        <Header booking={booking} viewer={viewer} />
        <BookingActions booking={booking} actor={viewer} />
        <BookingReview booking={booking} viewer={viewer} />
        <BookingFacts booking={booking} viewer={viewer} />
        <section className="flex flex-col gap-4" aria-labelledby="timeline-heading">
          <h2 id="timeline-heading" className="text-h2-sm font-bold">
            Timeline
          </h2>
          <StatusTimeline events={booking.events} viewer={viewer} />
        </section>
        {viewer === ACTORS.CUSTOMER && (
          <Button
            to={`/bookings/${booking.id}/receipt`}
            variant="secondary"
            className="self-start"
            data-testid="booking-receipt"
          >
            View receipt
          </Button>
        )}
      </div>
      <TripSummary
        testId="booking-summary"
        title={vehicleTitle(booking.vehicle)}
        coverUrls={booking.vehicle.coverUrls}
        dealership={booking.dealership}
        from={booking.startDate}
        to={booking.endDate}
        quote={booking.price}
      />
    </div>
  );
}

/**
 * One booking for its customer or dealer: status, actions, contact, payment and
 * timeline (PRD 5.10, 5.11).
 * @param {{ viewer: 'customer' | 'dealer', backTo: string, backLabel: string }} props
 */
export function BookingDetail({ viewer, backTo, backLabel }) {
  const { id } = useParams();
  const booking = useBooking(id);
  useDocumentTitle(booking.data ? `Booking ${booking.data.reference}` : 'Booking');

  if (booking.isError && isApiError(booking.error) && [403, 404].includes(booking.error.status)) {
    return <NotFoundPage />;
  }
  return (
    <div className="mx-auto flex w-full max-w-content flex-col gap-6 px-5 py-8 md:px-8 md:py-12">
      <Link
        to={backTo}
        className="inline-flex min-h-touch items-center gap-2 self-start text-sm font-semibold"
        data-testid="booking-back"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {backLabel}
      </Link>
      {booking.isPending && (
        <LoadingRegion label="Loading booking" className="flex flex-col gap-4">
          <Skeleton className="h-10 w-1/2" />
          <Skeleton className="h-40 w-full" />
        </LoadingRegion>
      )}
      {booking.isError && <ErrorState testId="booking-error" onRetry={() => booking.refetch()} />}
      {booking.data && <Body booking={booking.data} viewer={viewer} />}
    </div>
  );
}
