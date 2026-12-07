import { CarCard, ErrorState, LoadingRegion, Skeleton } from '../../components/ui/index.js';
import { cn } from '../../lib/cn.js';
import { CompareCheckbox } from '../compare/CompareCheckbox.jsx';
import { FavouriteButton } from '../favourites/FavouriteButton.jsx';
import { usePrefetchVehicle } from './useCatalogue.js';

/** Card grids: 280 px minimum on Home, 340 px on results (DESIGN_SYSTEM 4). */
const GRID = {
  compact: 'grid-cols-[repeat(auto-fill,minmax(min(var(--container-card-min),100%),1fr))]',
  results: 'grid-cols-[repeat(auto-fill,minmax(min(var(--container-card-min-results),100%),1fr))]',
};

function CardSkeleton() {
  return (
    <div className="flex flex-col overflow-hidden rounded-md border border-hairline bg-surface-1">
      <Skeleton className="aspect-4/3 rounded-none" />
      <div className="flex flex-col gap-3 p-5">
        <Skeleton className="h-5 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-7 w-2/3" />
      </div>
    </div>
  );
}

/**
 * Cars from a search query, with loading, error and empty states.
 * @param {{ query: import('@tanstack/react-query').UseQueryResult<any>, pageSize: number,
 *   testId: string, compact?: boolean, empty?: import('react').ReactNode,
 *   linkSearch?: string, items?: any[], compare?: boolean, priorityFirst?: boolean }} props
 *   `items` overrides `query.data.items` (for endpoints that return a bare list);
 *   `compare` adds the compare tick (results only, DESIGN_SYSTEM 7);
 *   `priorityFirst` loads the first photo eagerly when it is the page's main image.
 */
export function CarGrid({
  query,
  pageSize,
  testId,
  compact = false,
  empty = null,
  linkSearch = '',
  items,
  compare = false,
  priorityFirst = false,
}) {
  const prefetch = usePrefetchVehicle();
  const grid = cn('grid gap-6', compact ? GRID.compact : GRID.results);

  if (query.isPending) {
    return (
      <LoadingRegion label="Loading cars" className={grid}>
        {Array.from({ length: pageSize }, (_, i) => (
          <CardSkeleton key={i} />
        ))}
      </LoadingRegion>
    );
  }
  if (query.isError) {
    return <ErrorState testId={`${testId}-error`} onRetry={() => query.refetch()} />;
  }
  const cars = items ?? query.data.items;
  if (cars.length === 0) return empty;
  return (
    <ul className={cn(grid, query.isPlaceholderData && 'opacity-60')} data-testid={testId}>
      {cars.map((car, index) => (
        <li key={car.id} className="flex">
          <CarCard
            car={car}
            to={`/cars/${car.id}${linkSearch ? `?${linkSearch}` : ''}`}
            onPrefetch={() => prefetch(car.id)}
            className="flex-1"
            topRight={<FavouriteButton car={car} />}
            footer={compare ? <CompareCheckbox car={car} /> : null}
            priority={priorityFirst && index === 0}
          />
        </li>
      ))}
    </ul>
  );
}
