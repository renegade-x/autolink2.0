import { BOOKING_STATUSES, vehicleTitle } from '@autolink/shared';
import { CircleCheck, Send } from 'lucide-react';
import { useParams } from 'react-router';

import {
  Button,
  ErrorState,
  LoadingRegion,
  Skeleton,
  StatusBadge,
} from '../../components/ui/index.js';
import { isApiError } from '../../lib/api.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { NotFoundPage } from '../../pages/NotFoundPage.jsx';
import { useBooking } from '../bookings/useBookings.js';
import { CheckoutSteps } from './CheckoutSteps.jsx';
import { paymentSentence } from './paymentText.js';
import { TripSummary } from './TripSummary.jsx';

/** @param {{ booking: Record<string, any> }} props */
function Outcome({ booking }) {
  const confirmed = booking.status === BOOKING_STATUSES.CONFIRMED;
  const Icon = confirmed ? CircleCheck : Send;
  return (
    <section className="flex flex-col gap-5" aria-labelledby="confirmation-heading">
      <Icon aria-hidden="true" className="size-10 text-success" />
      <div className="flex flex-col gap-3">
        <h1
          id="confirmation-heading"
          className="heading text-h1-sm md:text-h1"
          data-testid="confirmation-title"
        >
          {confirmed ? 'Your car is booked' : 'Request sent'}
        </h1>
        <p className="flex flex-wrap items-center gap-3">
          <span>
            Reference{' '}
            <strong className="tabular" data-testid="confirmation-reference">
              {booking.reference}
            </strong>
          </span>
          <StatusBadge status={booking.status} data-testid="confirmation-status" />
        </p>
      </div>
      <p className="max-w-prose text-fg-muted">
        {confirmed
          ? `${booking.dealership.businessName} has your booking. Pickup is in ${booking.vehicle.pickupArea}, ${booking.vehicle.city}.`
          : `${booking.dealership.businessName} answers within 24 hours. If they do not, the request expires and nothing is charged.`}
      </p>
      <p className="text-sm" data-testid="confirmation-payment">
        {paymentSentence(booking.payment)}
      </p>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button to={`/bookings/${booking.id}`} data-testid="confirmation-booking">
          View booking
        </Button>
        <Button
          to={`/bookings/${booking.id}/receipt`}
          variant="secondary"
          data-testid="confirmation-receipt"
        >
          View receipt
        </Button>
        <Button to="/cars" variant="ghost" data-testid="confirmation-browse">
          Browse more cars
        </Button>
      </div>
    </section>
  );
}

/** After checkout: what happens next, with the trip summary (PRD 5.9). */
export function ConfirmationPage() {
  const { id } = useParams();
  const booking = useBooking(id);
  useDocumentTitle(booking.data ? `Booking ${booking.data.reference}` : 'Booking');

  if (booking.isError && isApiError(booking.error) && [403, 404].includes(booking.error.status)) {
    return <NotFoundPage />;
  }
  return (
    <div className="mx-auto flex w-full max-w-content flex-col gap-8 px-5 py-8 md:px-8 md:py-12">
      <CheckoutSteps current="done" />
      {booking.isPending && (
        <LoadingRegion label="Loading booking" className="flex flex-col gap-4">
          <Skeleton className="h-10 w-1/2" />
          <Skeleton className="h-24 w-full" />
        </LoadingRegion>
      )}
      {booking.isError && (
        <ErrorState testId="confirmation-error" onRetry={() => booking.refetch()} />
      )}
      {booking.data && (
        <div className="grid items-start gap-10 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <Outcome booking={booking.data} />
          </div>
          <TripSummary
            testId="confirmation-summary"
            title={vehicleTitle(booking.data.vehicle)}
            coverUrls={booking.data.vehicle.coverUrls}
            dealership={booking.data.dealership}
            from={booking.data.startDate}
            to={booking.data.endDate}
            quote={booking.data.price}
          />
        </div>
      )}
    </div>
  );
}
