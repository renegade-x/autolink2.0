import { LIMITS, PAGINATION, vehicleTitle } from '@autolink/shared';
import { ArrowRight, MessageSquare } from 'lucide-react';
import { Link } from 'react-router';

import {
  Button,
  EmptyState,
  ErrorState,
  LoadingRegion,
  PageHeader,
  Pagination,
  Select,
  Skeleton,
} from '../../components/ui/index.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { pageFromParam, useUrlParams } from '../../lib/useUrlParams.js';
import { useFleet } from '../fleet/useFleet.js';
import { ReplyBox } from './ReplyBox.jsx';
import { ReviewItem } from './ReviewItem.jsx';
import { ReviewSummary } from './ReviewSummary.jsx';
import { useDealerReviews } from './useReviews.js';

const PAGE_SIZE = 10;
const SCORE_OPTIONS = Array.from({ length: LIMITS.RATING.max }, (_, i) => {
  const score = LIMITS.RATING.max - i;
  return { value: String(score), label: `${score} ${score === 1 ? 'star' : 'stars'}` };
});

/** Filters from the URL; an unknown score is ignored rather than sent. */
function readFilters(params) {
  const rating = params.get('rating') ?? '';
  return {
    vehicleId: params.get('vehicleId') ?? '',
    rating: SCORE_OPTIONS.some((option) => option.value === rating) ? rating : '',
  };
}

function Filters({ filters, update }) {
  // The dealer's cars for the car filter: one page at the largest size is plenty here.
  const fleet = useFleet({ page: 1, pageSize: PAGINATION.MAX_PAGE_SIZE });
  const cars = (fleet.data?.items ?? []).map((v) => ({ value: v.id, label: vehicleTitle(v) }));
  const set = (key) => (event) => update({ [key]: event.target.value, page: null });
  return (
    <div className="grid items-end gap-4 sm:grid-cols-3" data-testid="dealer-reviews-filters">
      <Select
        id="filter-car"
        name="vehicleId"
        label="Car"
        placeholder="All cars"
        options={cars}
        value={filters.vehicleId}
        onChange={set('vehicleId')}
        data-testid="dealer-reviews-car"
      />
      <Select
        id="filter-rating"
        name="rating"
        label="Score"
        placeholder="All scores"
        options={SCORE_OPTIONS}
        value={filters.rating}
        onChange={set('rating')}
        data-testid="dealer-reviews-rating"
      />
      {(filters.vehicleId || filters.rating) && (
        <Button
          variant="ghost"
          onClick={() => update({ vehicleId: null, rating: null, page: null })}
          data-testid="dealer-reviews-clear"
        >
          Clear filters
        </Button>
      )}
    </div>
  );
}

function ReviewsBody({ list, filtered }) {
  if (list.isPending) {
    return (
      <LoadingRegion label="Loading reviews" className="flex flex-col gap-4">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-32 w-full" />
        ))}
      </LoadingRegion>
    );
  }
  if (list.isError) return <ErrorState onRetry={list.refetch} testId="dealer-reviews-error" />;
  if (list.data.total === 0) {
    return (
      <EmptyState
        icon={MessageSquare}
        title={filtered ? 'No reviews match' : 'No reviews yet'}
        description={
          filtered
            ? 'Try another car or score.'
            : 'Customers can review a trip once you mark the car returned.'
        }
        data-testid="dealer-reviews-empty"
      />
    );
  }
  return (
    <ul className="flex flex-col gap-6" data-testid="dealer-reviews-list">
      {list.data.items.map((review) => (
        <ReviewItem
          key={review.id}
          review={review}
          showCar
          replySlot={
            <div className="flex flex-col gap-3">
              <ReplyBox review={review} />
              <Link
                to={`/dealer/bookings/${review.bookingId}`}
                className="inline-flex min-h-touch items-center gap-2 self-start text-sm font-semibold text-accent-fg hover:underline"
                data-testid={`review-${review.id}-booking`}
              >
                View booking
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </div>
          }
        />
      ))}
    </ul>
  );
}

/** Dashboard Reviews (PRD 5.11): every review, rating summary, filters and replies. */
export function DealerReviewsPage() {
  useDocumentTitle('Reviews');
  const [params, update] = useUrlParams();
  const filters = readFilters(params);
  const page = pageFromParam(params.get('page'));
  const list = useDealerReviews({ ...filters, page, pageSize: PAGE_SIZE });
  const summary = list.data?.summary;
  const pageCount = list.data ? Math.ceil(list.data.total / PAGE_SIZE) : 0;

  return (
    <div
      className="flex flex-col gap-8 px-5 py-8 md:px-8 md:py-10"
      data-testid="dealer-reviews-page"
    >
      <PageHeader eyebrow="Dealer dashboard" title="Reviews" />
      {summary && (
        <ReviewSummary
          avgRating={summary.avgRating}
          reviewCount={summary.reviewCount}
          breakdown={summary.breakdown}
          stars={summary.stars}
          empty=""
          testId="dealer-reviews-summary"
          className="rounded-md border border-hairline bg-surface-1 p-6"
        />
      )}
      <Filters filters={filters} update={update} />
      <ReviewsBody list={list} filtered={Boolean(filters.vehicleId || filters.rating)} />
      {pageCount > 1 && (
        <Pagination
          page={page}
          pageCount={pageCount}
          onChange={(next) => update({ page: next === 1 ? null : next })}
          testIdPrefix="dealer-reviews-pages"
          className="self-center"
        />
      )}
    </div>
  );
}
