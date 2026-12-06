import { Button, ErrorState, LoadingRegion, Skeleton } from '../../components/ui/index.js';
import { ReviewItem } from './ReviewItem.jsx';

/**
 * Reviews loaded a page at a time, with "Show more reviews" while there are more.
 * @param {{ query: import('@tanstack/react-query').UseInfiniteQueryResult<any>,
 *   testId: string, showCar?: boolean }} props
 */
export function ReviewList({ query, testId, showCar = false }) {
  if (query.isPending) {
    return (
      <LoadingRegion label="Loading reviews" className="flex flex-col gap-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </LoadingRegion>
    );
  }
  if (query.isError)
    return <ErrorState testId={`${testId}-error`} onRetry={() => query.refetch()} />;
  const reviews = query.data.pages.flatMap((page) => page.items);
  if (reviews.length === 0) return null;
  return (
    <div className="flex flex-col gap-6">
      <ul className="flex flex-col gap-6" data-testid={testId}>
        {reviews.map((review) => (
          <ReviewItem key={review.id} review={review} showCar={showCar} />
        ))}
      </ul>
      {query.hasNextPage && (
        <Button
          variant="secondary"
          className="self-start"
          loading={query.isFetchingNextPage}
          onClick={() => query.fetchNextPage()}
          data-testid={`${testId}-more`}
        >
          Show more reviews
        </Button>
      )}
    </div>
  );
}
