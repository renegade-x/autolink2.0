import { CarFront } from 'lucide-react';
import { useParams } from 'react-router';

import {
  EmptyState,
  ErrorState,
  LoadingRegion,
  monogram,
  Skeleton,
} from '../../components/ui/index.js';
import { isApiError } from '../../lib/api.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { NotFoundPage } from '../../pages/NotFoundPage.jsx';
import { DetailSection, TrustFacts } from '../car/CarDetails.jsx';
import { ReviewList } from '../reviews/ReviewList.jsx';
import { ReviewSummary } from '../reviews/ReviewSummary.jsx';
import { useDealershipReviews } from '../reviews/useReviews.js';
import { CarGrid } from '../search/CarGrid.jsx';
import { useDealershipFleet, usePublicDealership } from './useDealership.js';

const FLEET_SKELETONS = 3;

function Logo({ dealership }) {
  if (dealership.logoUrl) {
    return (
      <img src={dealership.logoUrl} alt="" className="size-16 shrink-0 rounded-md object-cover" />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="font-wide inline-flex size-16 shrink-0 items-center justify-center rounded-md bg-surface-3 text-h2-sm font-bold text-fg-muted"
    >
      {monogram(dealership.businessName)}
    </span>
  );
}

function Profile({ dealership }) {
  return (
    <div className="grid items-start gap-8 lg:grid-cols-3">
      <header className="flex flex-col gap-5 lg:col-span-2">
        <div className="flex items-center gap-4">
          <Logo dealership={dealership} />
          <div className="flex flex-col gap-1">
            <h1 className="heading text-h1-sm md:text-h1" data-testid="dealer-name">
              {dealership.businessName}
            </h1>
            <p className="text-fg-muted">
              {dealership.area}, {dealership.city}
            </p>
          </div>
        </div>
        {dealership.about && (
          <p className="max-w-prose whitespace-pre-line text-fg-muted" data-testid="dealer-about">
            {dealership.about}
          </p>
        )}
      </header>
      <aside
        className="flex flex-col gap-5 rounded-md border border-hairline bg-surface-1 p-6"
        data-testid="dealer-contact"
      >
        <address className="flex flex-col gap-1 text-sm not-italic text-fg-muted">
          <span>{dealership.addressLine}</span>
          <span>
            {dealership.area}, {dealership.city}
          </span>
          <a
            href={`tel:${dealership.phone}`}
            className="font-semibold text-fg hover:underline"
            data-testid="dealer-phone"
          >
            {dealership.phone}
          </a>
          {dealership.openingHours && <span>Open {dealership.openingHours}</span>}
        </address>
        <TrustFacts stats={dealership.stats} className="border-t border-hairline pt-5" />
      </aside>
    </div>
  );
}

function Reviews({ dealershipId }) {
  const reviews = useDealershipReviews(dealershipId);
  const summary = reviews.data?.pages[0].summary;
  return (
    <div className="flex flex-col gap-8">
      {reviews.isSuccess && (
        <ReviewSummary
          avgRating={summary?.avgRating ?? null}
          reviewCount={summary?.reviewCount ?? 0}
          breakdown={summary?.breakdown ?? null}
          stars={summary?.stars}
          empty="No reviews yet."
          testId="dealer-rating"
        />
      )}
      <ReviewList query={reviews} testId="dealer-reviews" showCar />
    </div>
  );
}

/**
 * /dealers/:id: a dealership's profile, trust numbers, live cars and reviews
 * (PRD 5.2). Public.
 */
export function DealerPage() {
  const { id } = useParams();
  const dealership = usePublicDealership(id);
  const fleet = useDealershipFleet(id);
  useDocumentTitle(dealership.data?.businessName ?? 'Dealership');

  if (dealership.isError && isApiError(dealership.error) && dealership.error.status === 404) {
    return <NotFoundPage />;
  }
  return (
    <div
      className="mx-auto flex w-full max-w-content flex-col gap-10 px-5 py-8 md:px-8 md:py-12"
      data-testid="dealer-page"
    >
      {dealership.isPending && (
        <LoadingRegion label="Loading dealership" className="flex flex-col gap-4">
          <Skeleton className="h-16 w-2/3" />
          <Skeleton className="h-32 w-full" />
        </LoadingRegion>
      )}
      {dealership.isError && (
        <ErrorState testId="dealer-error" onRetry={() => dealership.refetch()} />
      )}
      {dealership.data && (
        <>
          <Profile dealership={dealership.data} />
          <DetailSection id="dealer-cars-title" title="Cars">
            <CarGrid
              query={fleet}
              pageSize={FLEET_SKELETONS}
              testId="dealer-cars"
              compact
              empty={
                <EmptyState
                  icon={CarFront}
                  title="No cars available right now"
                  description="This dealership has no cars listed at the moment. Check back soon."
                  data-testid="dealer-cars-empty"
                />
              }
            />
          </DetailSection>
          <DetailSection id="dealer-reviews-title" title="Reviews">
            <Reviews dealershipId={id} />
          </DetailSection>
        </>
      )}
    </div>
  );
}
