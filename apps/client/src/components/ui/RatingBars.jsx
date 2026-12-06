import { cn } from '../../lib/cn.js';

const ASPECTS = [
  ['cleanliness', 'Cleanliness'],
  ['condition', 'Condition'],
  ['communication', 'Communication'],
  ['value', 'Value'],
];

/**
 * The four aspect averages as bars, value right-aligned (DESIGN_SYSTEM 7).
 * @param {{ breakdown: Record<string, number>, className?: string }} props
 */
export function RatingBars({ breakdown, className }) {
  return (
    <dl className={cn('grid gap-3 sm:grid-cols-2', className)} data-testid="rating-bars">
      {ASPECTS.map(([key, label]) => (
        <div key={key} className="flex flex-col gap-1">
          <div className="flex justify-between text-sm">
            <dt className="text-fg-muted">{label}</dt>
            <dd className="font-semibold tabular">{breakdown[key].toFixed(1)}</dd>
          </div>
          <div className="h-1 overflow-hidden rounded-sm bg-surface-3" aria-hidden="true">
            <div className="h-full bg-accent" style={{ width: `${(breakdown[key] / 5) * 100}%` }} />
          </div>
        </div>
      ))}
    </dl>
  );
}
