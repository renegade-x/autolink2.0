import { LIMITS } from '@autolink/shared';

import { RatingBars } from '../../components/ui/index.js';
import { cn } from '../../lib/cn.js';

const STAR_ROWS = Array.from(
  { length: LIMITS.RATING.max - LIMITS.RATING.min + 1 },
  (_, i) => LIMITS.RATING.max - i,
);

/** How many reviews gave each star count, as bars (5 at the top). */
function StarCounts({ stars, total }) {
  return (
    <dl className="flex flex-col gap-1.5" data-testid="review-star-counts">
      {STAR_ROWS.map((score) => (
        <div key={score} className="flex items-center gap-3 text-sm">
          <dt className="w-14 shrink-0 text-fg-muted tabular">{score} stars</dt>
          <div className="h-1 flex-1 overflow-hidden rounded-sm bg-surface-3" aria-hidden="true">
            <div
              className="h-full bg-accent"
              style={{ width: `${total ? (stars[score] / total) * 100 : 0}%` }}
            />
          </div>
          <dd className="w-8 shrink-0 text-right font-semibold tabular">{stars[score]}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Average, count, the four aspects and (when known) the star counts.
 * @param {{ avgRating: number | null, reviewCount: number,
 *   breakdown: Record<string, number> | null, stars?: Record<number, number> | null,
 *   empty: string, testId: string, className?: string }} props
 */
export function ReviewSummary({
  avgRating,
  reviewCount,
  breakdown,
  stars,
  empty,
  testId,
  className,
}) {
  if (!reviewCount || avgRating === null) {
    return (
      <p className="text-sm text-fg-muted" data-testid={`${testId}-empty`}>
        {empty}
      </p>
    );
  }
  return (
    <div className={cn('flex flex-col gap-6', className)} data-testid={testId}>
      <p className="flex items-center gap-3">
        <span className="font-wide text-h2 font-bold tabular">{avgRating.toFixed(1)}</span>
        <span className="text-sm text-fg-muted">
          out of {LIMITS.RATING.max}, from {reviewCount} {reviewCount === 1 ? 'review' : 'reviews'}
        </span>
      </p>
      <div className="grid gap-6 md:grid-cols-2">
        {stars && <StarCounts stars={stars} total={reviewCount} />}
        {breakdown && (
          <RatingBars breakdown={breakdown} className={stars ? 'sm:grid-cols-1' : ''} />
        )}
      </div>
    </div>
  );
}
