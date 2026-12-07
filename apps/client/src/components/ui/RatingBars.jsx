import { REVIEW_ASPECTS } from '@autolink/shared';

import { cn } from '../../lib/cn.js';

/**
 * The four aspect averages as bars, value right-aligned (DESIGN_SYSTEM 7).
 * @param {{ breakdown: Record<string, number>, className?: string }} props
 */
export function RatingBars({ breakdown, className }) {
  return (
    <dl className={cn('grid gap-3 sm:grid-cols-2', className)} data-testid="rating-bars">
      {REVIEW_ASPECTS.map(({ key, label }) => (
        // dt and dd sit directly in the item div, as a description list requires.
        <div key={key} className="flex flex-wrap items-baseline justify-between gap-y-1 text-sm">
          <dt className="text-fg-muted">{label}</dt>
          <dd className="font-semibold tabular">{breakdown[key].toFixed(1)}</dd>
          <dd className="h-1 w-full overflow-hidden rounded-sm bg-surface-3" aria-hidden="true">
            <div className="h-full bg-accent" style={{ width: `${(breakdown[key] / 5) * 100}%` }} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
