import { formatDate, formatDays } from '@autolink/shared';
import { Car } from 'lucide-react';

import { DealerLine, PriceBreakdown } from '../../components/ui/index.js';
import { cn } from '../../lib/cn.js';
import { PHOTO_SIZES, srcSet } from '../../lib/images.js';

/** @param {{ urls?: Record<number, string> | null }} props */
function Cover({ urls }) {
  if (!urls) {
    return (
      <div className="flex aspect-16/9 w-full items-center justify-center rounded-sm bg-surface-2">
        <Car aria-hidden="true" className="size-10 text-fg-muted" />
      </div>
    );
  }
  return (
    <img
      src={urls[800] ?? urls[400]}
      srcSet={srcSet(urls)}
      sizes={PHOTO_SIZES.card}
      alt=""
      className="aspect-16/9 w-full rounded-sm object-cover"
    />
  );
}

/**
 * The trip at a glance (DESIGN_SYSTEM 8.5: summary card right): car, dealer,
 * dates, rental kind and the full price breakdown.
 * @param {{ title: string, coverUrls?: Record<number, string> | null,
 *   dealership: { businessName: string, area?: string, city?: string, logoUrl?: string | null },
 *   from: string, to: string, quote?: import('@autolink/shared').Quote | null,
 *   className?: string, testId?: string }} props
 */
export function TripSummary({ title, coverUrls, dealership, from, to, quote, className, testId }) {
  return (
    <section
      aria-label="Trip summary"
      className={cn(
        'flex flex-col gap-5 rounded-md border border-hairline bg-surface-1 p-6',
        className,
      )}
      data-testid={testId}
    >
      <Cover urls={coverUrls} />
      <div className="flex flex-col gap-3">
        <h2 className="text-h2-sm font-bold" data-testid={testId && `${testId}-title`}>
          {title}
        </h2>
        <DealerLine
          name={dealership.businessName}
          area={dealership.area}
          city={dealership.city}
          logoUrl={dealership.logoUrl}
        />
      </div>
      <dl className="grid grid-cols-2 gap-3 border-y border-hairline py-4 text-sm">
        <div>
          <dt className="eyebrow">Pickup</dt>
          <dd className="mt-1 font-semibold">{formatDate(from)}</dd>
        </div>
        <div>
          <dt className="eyebrow">Return</dt>
          <dd className="mt-1 font-semibold">{formatDate(to)}</dd>
        </div>
        {quote && (
          <div className="col-span-2 text-fg-muted">
            {formatDays(quote.days)}, {quote.withDriver ? 'with driver' : 'self-drive'}
          </div>
        )}
      </dl>
      {quote && <PriceBreakdown quote={quote} testIdPrefix={testId && `${testId}-price`} />}
    </section>
  );
}
