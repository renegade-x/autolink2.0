import { formatDate, LIMITS, REVIEW_ASPECTS, vehicleTitle } from '@autolink/shared';
import { Star } from 'lucide-react';

/** "★ 4" with a spoken alternative. */
function Score({ rating }) {
  return (
    <span className="inline-flex items-center gap-1 text-sm font-semibold">
      <Star aria-hidden="true" className="size-4 fill-current text-accent-fg" />
      <span aria-hidden="true" className="tabular">
        {rating}
      </span>
      <span className="sr-only">
        Rated {rating} out of {LIMITS.RATING.max}
      </span>
    </span>
  );
}

/**
 * One review: score, who and when, the four aspects, the comment and the
 * dealer's reply. `replySlot` replaces the reply block (the dealer's reply form).
 * @param {{ review: Record<string, any>, showCar?: boolean,
 *   replySlot?: import('react').ReactNode, as?: 'li' | 'div' }} props
 */
export function ReviewItem({ review, showCar = false, replySlot, as: Tag = 'li' }) {
  return (
    <Tag
      className="flex flex-col gap-3 border-b border-hairline pb-6 last:border-b-0"
      data-testid={`review-${review.id}`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Score rating={review.rating} />
        <span className="text-sm font-semibold">{review.reviewerName}</span>
        <span className="text-meta text-fg-muted">{formatDate(review.createdAt, 'long')}</span>
      </div>
      {showCar && (
        <p className="text-meta text-fg-muted" data-testid={`review-${review.id}-car`}>
          {vehicleTitle(review.vehicle)}
        </p>
      )}
      <dl className="flex flex-wrap gap-x-4 gap-y-1 text-meta text-fg-muted">
        {REVIEW_ASPECTS.map(({ key, label }) => (
          <div key={key} className="flex gap-1">
            <dt>{label}</dt>
            <dd className="font-semibold text-fg tabular">{review[key]}</dd>
          </div>
        ))}
      </dl>
      {review.comment && <p className="max-w-prose text-sm">{review.comment}</p>}
      {replySlot ??
        (review.dealerReply && (
          <div
            className="flex max-w-prose flex-col gap-1 border-l-2 border-hairline pl-4"
            data-testid={`review-${review.id}-reply`}
          >
            <p className="text-meta font-semibold">Reply from the dealership</p>
            <p className="text-sm text-fg-muted">{review.dealerReply}</p>
          </div>
        ))}
    </Tag>
  );
}
