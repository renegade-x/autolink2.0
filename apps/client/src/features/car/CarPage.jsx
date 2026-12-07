import { addDaysToDate, LIMITS, todayInKarachi, vehicleTitle } from '@autolink/shared';
import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router';

import { ErrorState, LoadingRegion, RatingStars, Skeleton } from '../../components/ui/index.js';
import { isApiError } from '../../lib/api.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { NotFoundPage } from '../../pages/NotFoundPage.jsx';
import { FavouriteButton } from '../favourites/FavouriteButton.jsx';
import { VehicleReviews } from '../reviews/VehicleReviews.jsx';
import { CarGrid } from '../search/CarGrid.jsx';
import { readSearch, searchToParams } from '../search/searchParams.js';
import {
  usePublicVehicle,
  useSimilarVehicles,
  useVehicleAvailability,
} from '../search/useCatalogue.js';
import { BookingCard } from './BookingCard.jsx';
import { DealerCard, DetailSection, FeatureList, RuleList, SpecChips } from './CarDetails.jsx';
import { Gallery } from './Gallery.jsx';
import { MobileBookBar } from './MobileBookBar.jsx';

/** The calendar shows booked days for the next 120 days. */
function availabilityWindow() {
  const from = todayInKarachi();
  return { from, to: addDaysToDate(from, LIMITS.AVAILABILITY_RANGE_MAX_DAYS - 1) };
}

function CarPageSkeleton() {
  return (
    <LoadingRegion label="Loading car" className="flex flex-col gap-6">
      <Skeleton className="aspect-16/9 w-full" />
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-6 w-1/3" />
    </LoadingRegion>
  );
}

/** Car detail (DESIGN_SYSTEM 8.3). Trip dates and rental kind live in the URL. */
export function CarPage() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const search = readSearch(params);
  const trip = { from: search.from, to: search.to, driver: search.driver };
  const vehicle = usePublicVehicle(id);
  const availability = useVehicleAvailability(id, availabilityWindow());
  const similar = useSimilarVehicles(id);
  const title = vehicle.data ? vehicleTitle(vehicle.data) : 'Car';
  useDocumentTitle(title);

  // The URL only keeps whole ranges (readSearch drops a lone pickup date), so the first
  // click of a range waits here until the return date is picked (bug B22).
  const [pendingFrom, setPendingFrom] = useState();
  const pickerTrip = pendingFrom ? { ...trip, from: pendingFrom, to: undefined } : trip;

  const onTripChange = (patch) => {
    if (patch.from && !patch.to && 'to' in patch) {
      setPendingFrom(patch.from);
      return;
    }
    setPendingFrom(undefined);
    // An in-page change, not a new page: without preventScrollReset the router scrolls to
    // the top on every date click, closing the picker under the pointer (bug B20).
    setParams(searchToParams({ ...trip, ...patch }), { replace: true, preventScrollReset: true });
  };

  if (vehicle.isError && isApiError(vehicle.error) && vehicle.error.status === 404) {
    return <NotFoundPage />;
  }

  return (
    <div className="mx-auto flex w-full max-w-content flex-col gap-8 px-5 pt-8 pb-28 md:px-8 md:pt-12 lg:pb-12">
      {vehicle.isPending && <CarPageSkeleton />}
      {vehicle.isError && <ErrorState testId="car-error" onRetry={() => vehicle.refetch()} />}
      {vehicle.data && (
        <>
          {/*
           * Reading order: photos and title, booking card, then the details. Below lg the card
           * comes right after the specs instead of after the reviews (B24); from lg it moves to
           * the side column beside the gallery (B21) and stays in view while scrolling.
           */}
          <div className="grid gap-8 lg:grid-cols-3 lg:grid-rows-[auto_1fr] lg:gap-x-10">
            <div className="flex flex-col gap-8 lg:col-span-2" data-testid="car-main">
              <Gallery photos={vehicle.data.images} title={title} />
              <header className="flex flex-col gap-3">
                <div className="flex items-start justify-between gap-4">
                  <h1 className="heading text-h1-sm md:text-h1" data-testid="car-title">
                    {title}
                  </h1>
                  <FavouriteButton car={vehicle.data} look="inline" className="shrink-0" />
                </div>
                <p className="flex flex-wrap items-center gap-3 text-sm text-fg-muted">
                  <RatingStars average={vehicle.data.avgRating} count={vehicle.data.reviewCount} />
                  <span>
                    Pickup in {vehicle.data.pickupArea}, {vehicle.data.city}
                  </span>
                </p>
                <SpecChips vehicle={vehicle.data} />
              </header>
            </div>
            <div
              className="lg:sticky lg:top-24 lg:col-start-3 lg:row-span-2 lg:row-start-1 lg:self-start"
              data-testid="car-booking"
            >
              <BookingCard
                vehicle={vehicle.data}
                trip={pickerTrip}
                onTripChange={onTripChange}
                unavailable={availability.data?.unavailable ?? []}
              />
            </div>
            <div className="flex flex-col gap-8 lg:col-span-2" data-testid="car-details">
              {vehicle.data.description && (
                <DetailSection id="car-about" title="About this car">
                  <p className="max-w-prose whitespace-pre-line text-fg-muted">
                    {vehicle.data.description}
                  </p>
                </DetailSection>
              )}
              <DetailSection id="car-features-title" title="Features">
                <FeatureList features={vehicle.data.features} />
              </DetailSection>
              <DetailSection id="car-rules-title" title="Rules of the car">
                <RuleList rules={vehicle.data.rules} />
              </DetailSection>
              <DetailSection id="car-rating-title" title="Reviews">
                <VehicleReviews vehicle={vehicle.data} />
              </DetailSection>
              <DetailSection id="car-dealer-title" title="Dealership">
                <DealerCard dealership={vehicle.data.dealership} />
              </DetailSection>
            </div>
          </div>
          <section aria-labelledby="car-similar" className="flex flex-col gap-6">
            <h2 id="car-similar" className="heading text-h2-sm">
              Similar cars
            </h2>
            <CarGrid
              query={similar}
              items={similar.data}
              pageSize={LIMITS.SIMILAR_VEHICLES_MAX}
              testId="car-similar-grid"
              compact
              linkSearch={searchToParams(trip).toString()}
              empty={<p className="text-sm text-fg-muted">No similar cars right now.</p>}
            />
          </section>
          <MobileBookBar vehicle={vehicle.data} trip={trip} />
        </>
      )}
    </div>
  );
}
