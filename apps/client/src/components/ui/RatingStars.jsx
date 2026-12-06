import { Star } from 'lucide-react';

import { cn } from '../../lib/cn.js';

/**
 * Read-only rating: star, average and review count, with a spoken alternative
 * (DESIGN_SYSTEM 6). Cars without reviews say "New".
 * @param {{ average: number | null, count: number, className?: string } & Record<string, any>} props
 */
export function RatingStars({ average, count, className, ...props }) {
  if (!count || average === null) {
    return (
      <span className={cn('text-meta font-semibold text-fg-muted', className)} {...props}>
        New
      </span>
    );
  }
  const shown = average.toFixed(1);
  return (
    <span className={cn('inline-flex items-center gap-1 text-meta', className)} {...props}>
      <Star aria-hidden="true" className="size-4 fill-current text-accent-fg" />
      <span aria-hidden="true" className="font-semibold tabular">
        {shown}
      </span>
      <span aria-hidden="true" className="text-fg-muted tabular">
        ({count})
      </span>
      <span className="sr-only">
        Rated {shown} out of 5 from {count} {count === 1 ? 'review' : 'reviews'}
      </span>
    </span>
  );
}
