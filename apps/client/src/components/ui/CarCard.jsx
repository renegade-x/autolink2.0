import {
  formatDays,
  formatPKR,
  FUEL_LABELS,
  TRANSMISSION_LABELS,
  vehicleTitle,
} from '@autolink/shared';
import { Link } from 'react-router';

import { cn } from '../../lib/cn.js';
import { PHOTO_SIZES, srcSet } from '../../lib/images.js';
import { DealerLine } from './DealerLine.jsx';
import { RatingStars } from './RatingStars.jsx';

/** "Great deal" uses rosso (DESIGN_SYSTEM 2.3, item 3); "Instant book" is neutral. */
function Badges({ greatDeal, instantBook }) {
  if (!greatDeal && !instantBook) return null;
  return (
    <div className="absolute top-3 left-3 flex flex-wrap gap-2">
      {greatDeal && (
        <span className="eyebrow rounded-sm bg-rosso px-2 py-1 text-on-rosso">Great deal</span>
      )}
      {instantBook && (
        <span className="eyebrow rounded-sm bg-scrim px-2 py-1 text-on-photo">Instant book</span>
      )}
    </div>
  );
}

/** Trip total when dates are set, the daily rate otherwise (PRD 5.5). */
function Price({ car, testId }) {
  if (car.quote) {
    return (
      <p className="flex shrink-0 flex-col items-end leading-tight" data-testid={testId}>
        <span className="text-lg font-bold whitespace-nowrap tabular">
          {formatPKR(car.quote.total)}
        </span>
        <span className="text-meta text-fg-muted">total for {formatDays(car.quote.days)}</span>
      </p>
    );
  }
  return (
    <p className="flex shrink-0 flex-col items-end leading-tight" data-testid={testId}>
      <span className="text-lg font-bold whitespace-nowrap tabular">
        {formatPKR(car.pricePerDay)}
      </span>
      <span className="text-meta text-fg-muted">per day</span>
    </p>
  );
}

/**
 * A car in a grid (DESIGN_SYSTEM 7). The title link covers the whole card;
 * `onPrefetch` runs on hover and focus so the car page opens fast.
 * `topRight` (on the photo) and `footer` (under the dealer line) hold controls such
 * as the heart and the compare tick; they sit above the card link.
 * `priority` loads the photo at once and first, for the card that is likely the
 * largest thing on screen (first result); other photos load lazily.
 * @param {{ car: Record<string, any>, to: string, onPrefetch?: () => void,
 *   headingLevel?: 'h2' | 'h3', className?: string, topRight?: import('react').ReactNode,
 *   footer?: import('react').ReactNode, priority?: boolean }} props
 */
export function CarCard({
  car,
  to,
  onPrefetch,
  headingLevel: Heading = 'h3',
  className,
  topRight,
  footer,
  priority = false,
}) {
  const title = vehicleTitle(car);
  const testId = `car-card-${car.id}`;
  const specs = [
    TRANSMISSION_LABELS[car.transmission],
    FUEL_LABELS[car.fuel],
    `${car.seats} seats`,
  ].join(' · ');
  return (
    <article
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-md border border-hairline bg-surface-1',
        'transition-colors duration-(--duration-fast) hover:border-fg-subtle focus-within:border-fg-subtle',
        className,
      )}
      data-testid={testId}
      onMouseEnter={onPrefetch}
      onFocus={onPrefetch}
    >
      <div className="relative aspect-4/3 overflow-hidden bg-surface-2">
        {car.cover && (
          <img
            src={car.cover.urls[800]}
            srcSet={srcSet(car.cover.urls)}
            sizes={PHOTO_SIZES.card}
            alt=""
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : undefined}
            className="size-full object-cover transition-transform duration-(--duration-base) ease-(--ease-out-soft) motion-safe:group-hover:scale-103"
          />
        )}
        <Badges greatDeal={car.greatDeal} instantBook={car.instantBook} />
        {topRight && <div className="absolute top-3 right-3">{topRight}</div>}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex items-start justify-between gap-4">
          <Heading className="text-base font-semibold leading-snug">
            <Link
              to={to}
              className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-focus"
              data-testid={`${testId}-link`}
            >
              {title}
            </Link>
          </Heading>
          <Price car={car} testId={`${testId}-price`} />
        </div>
        <p className="text-meta text-fg-muted">{specs}</p>
        <div className="flex items-center gap-3 text-meta">
          <RatingStars average={car.avgRating} count={car.reviewCount} />
          {car.tripCount > 0 && (
            <span className="text-fg-muted tabular">
              {car.tripCount} {car.tripCount === 1 ? 'trip' : 'trips'}
            </span>
          )}
        </div>
        <DealerLine
          className="mt-auto border-t border-hairline pt-3"
          name={car.dealership.businessName}
          area={car.dealership.area}
          city={car.dealership.city}
          logoUrl={car.dealership.logoUrl}
        />
        {footer}
      </div>
    </article>
  );
}
