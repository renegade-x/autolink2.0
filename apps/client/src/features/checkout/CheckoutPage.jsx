import {
  cancellationDeadline,
  formatDateTime,
  formatDays,
  formatRange,
  RENTAL_KINDS,
  vehicleTitle,
} from '@autolink/shared';
import { CalendarX } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';

import {
  Button,
  EmptyState,
  ErrorState,
  FormAlert,
  LoadingRegion,
  PageHeader,
  Skeleton,
} from '../../components/ui/index.js';
import { errorMessage, isApiError } from '../../lib/api.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { useFocusOnChange } from '../../lib/useFocusOnChange.js';
import { NotFoundPage } from '../../pages/NotFoundPage.jsx';
import { tripWithDriver } from '../car/BookingCard.jsx';
import { readSearch, searchToParams } from '../search/searchParams.js';
import { usePublicVehicle, useQuote } from '../search/useCatalogue.js';
import { CheckoutSteps } from './CheckoutSteps.jsx';
import { PaymentForm } from './PaymentForm.jsx';
import { TripSummary } from './TripSummary.jsx';
import { useCreateBooking } from './useCheckout.js';

function CheckoutSkeleton() {
  return (
    <LoadingRegion label="Loading checkout" className="grid gap-10 lg:grid-cols-3">
      <div className="flex flex-col gap-4 lg:col-span-2">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-24 w-full" />
      </div>
      <Skeleton className="h-96 w-full" />
    </LoadingRegion>
  );
}

/**
 * Step 1: the trip as it will be booked, with the booking type and cancellation
 * terms (PRD 5.7, 5.8). Unavailable dates send the customer back to the car page.
 */
function TripStep({ vehicle, trip, quote, changeDatesTo, onContinue }) {
  if (quote.isPending) return <Skeleton className="h-40 w-full" />;
  if (quote.isError) {
    return <FormAlert message={errorMessage(quote.error)} testId="checkout-quote-error" />;
  }
  const { available } = quote.data;
  return (
    <section className="flex flex-col gap-6" aria-labelledby="checkout-trip-heading">
      <h2 id="checkout-trip-heading" className="text-h2-sm font-bold">
        Your trip
      </h2>
      <dl className="flex flex-col gap-3 text-sm">
        <div className="flex flex-wrap gap-x-2">
          <dt className="text-fg-muted">Dates:</dt>
          <dd className="font-semibold" data-testid="checkout-dates">
            {formatRange(trip.from, trip.to)} ({formatDays(quote.data.quote.days)})
          </dd>
        </div>
        <div className="flex flex-wrap gap-x-2">
          <dt className="text-fg-muted">Rental:</dt>
          <dd className="font-semibold">
            {quote.data.quote.withDriver ? 'With driver' : 'Self-drive'}
          </dd>
        </div>
        <div className="flex flex-wrap gap-x-2">
          <dt className="text-fg-muted">Pickup:</dt>
          <dd className="font-semibold">
            {vehicle.pickupArea}, {vehicle.city}
          </dd>
        </div>
      </dl>
      <p className="text-sm" data-testid="checkout-booking-type">
        {vehicle.instantBook
          ? 'Instant booking: your trip is confirmed as soon as you book.'
          : 'Request to book: the dealership answers within 24 hours.'}{' '}
        Free cancellation until {formatDateTime(cancellationDeadline(trip.from))}.
      </p>
      {!available && (
        <FormAlert
          message="These dates are no longer free. Choose other dates."
          testId="checkout-unavailable"
        />
      )}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        <Button to={changeDatesTo} variant="secondary" data-testid="checkout-change-dates">
          Change dates
        </Button>
        <Button onClick={onContinue} disabled={!available} data-testid="checkout-continue">
          Continue to payment
        </Button>
      </div>
    </section>
  );
}

/** Missing or broken trip parameters: nothing to check out. */
function NoTrip({ carPath }) {
  return (
    <EmptyState
      icon={CalendarX}
      data-testid="checkout-no-trip"
      title="Pick your dates first"
      description="Choose pickup and return dates on the car page, then book."
      action={
        <Button to={carPath} data-testid="checkout-back-to-car">
          Back to the car
        </Button>
      }
    />
  );
}

/**
 * Checkout at /book/:vehicleId?from&to&driver (PRD 5.9, DESIGN_SYSTEM 8.5):
 * Trip → Payment → Done, with the summary card on the right.
 */
export function CheckoutPage() {
  const { vehicleId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { from, to, driver } = readSearch(params);
  const [step, setStep] = useState('trip');
  const stepRef = useFocusOnChange(step);
  const vehicle = usePublicVehicle(vehicleId);
  const withDriver = vehicle.data ? tripWithDriver(vehicle.data.driverOption, driver) : false;
  const quote = useQuote({ vehicleId, from, to, withDriver });
  const createBooking = useCreateBooking();
  useDocumentTitle('Checkout');

  if (vehicle.isError && isApiError(vehicle.error) && vehicle.error.status === 404) {
    return <NotFoundPage />;
  }

  const tripQuery = String(
    searchToParams({
      from,
      to,
      driver: withDriver ? RENTAL_KINDS.WITH_DRIVER : RENTAL_KINDS.SELF_DRIVE,
    }),
  );
  const carPath = `/cars/${vehicleId}${tripQuery ? `?${tripQuery}` : ''}`;
  const trip = { vehicleId, from, to, withDriver };

  const onPay = (payment, { onError }) =>
    createBooking.mutate(
      { ...trip, ...payment },
      {
        onSuccess: ({ booking }) =>
          navigate(`/bookings/${booking.id}/confirmation`, { replace: true }),
        onError,
      },
    );

  return (
    <div className="mx-auto flex w-full max-w-content flex-col gap-8 px-5 py-8 md:px-8 md:py-12">
      <PageHeader
        eyebrow="Checkout"
        title={vehicle.data?.instantBook ? 'Book your car' : 'Request to book'}
      />
      <CheckoutSteps current={step} />
      {vehicle.isPending && <CheckoutSkeleton />}
      {vehicle.isError && <ErrorState testId="checkout-error" onRetry={() => vehicle.refetch()} />}
      {vehicle.data && !(from && to) && <NoTrip carPath={carPath} />}
      {vehicle.data && from && to && (
        <div className="grid items-start gap-10 lg:grid-cols-3">
          <div
            ref={stepRef}
            tabIndex={-1}
            className="outline-none lg:col-span-2"
            data-testid="checkout-step"
          >
            {step === 'trip' ? (
              <TripStep
                vehicle={vehicle.data}
                trip={trip}
                quote={quote}
                changeDatesTo={carPath}
                onContinue={() => setStep('payment')}
              />
            ) : (
              <PaymentForm
                total={quote.data?.quote.total ?? 0}
                instantBook={vehicle.data.instantBook}
                pending={createBooking.isPending}
                onSubmit={onPay}
                onBack={() => setStep('trip')}
                changeDatesTo={carPath}
              />
            )}
          </div>
          <TripSummary
            className="lg:sticky lg:top-24"
            testId="checkout-summary"
            title={vehicleTitle(vehicle.data)}
            coverUrls={vehicle.data.images[0]?.urls}
            dealership={vehicle.data.dealership}
            from={from}
            to={to}
            quote={quote.data?.quote}
          />
        </div>
      )}
    </div>
  );
}
