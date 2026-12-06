import { ACTORS, BOOKING_STATUSES as S, formatDateTime } from '@autolink/shared';

import { cn } from '../../lib/cn.js';

/** What happened, by the status the booking moved to (and from). */
function eventTitle({ fromStatus, toStatus }) {
  if (fromStatus === null) return toStatus === S.CONFIRMED ? 'Booked' : 'Request sent';
  switch (toStatus) {
    case S.CONFIRMED:
      return 'Accepted';
    case S.DECLINED:
      return 'Declined';
    case S.CANCELLED:
      return 'Cancelled';
    case S.EXPIRED:
      return 'Expired';
    case S.ACTIVE:
      return 'Picked up';
    case S.COMPLETED:
      return 'Returned';
    default:
      return toStatus;
  }
}

/** "by you", "by the dealership", "automatically". */
function byWhom(actorRole, viewer) {
  if (actorRole === ACTORS.SYSTEM) return 'automatically';
  if (actorRole === viewer) return 'by you';
  return actorRole === ACTORS.DEALER ? 'by the dealership' : 'by the customer';
}

/**
 * The booking's history, oldest first (DESIGN_SYSTEM 7: time and actor per event).
 * @param {{ events: Array<{ fromStatus: string | null, toStatus: string, actorRole: string,
 *   note: string | null, createdAt: string }>, viewer: 'customer' | 'dealer',
 *   className?: string, testId?: string }} props
 */
export function StatusTimeline({ events, viewer, className, testId = 'timeline' }) {
  return (
    <ol className={cn('flex flex-col', className)} data-testid={testId}>
      {events.map((event, index) => {
        const latest = index === events.length - 1;
        return (
          <li
            key={`${event.createdAt}-${event.toStatus}`}
            className="relative flex gap-4 pb-6 last:pb-0"
            data-testid={`${testId}-event-${index}`}
          >
            {!latest && (
              <span
                aria-hidden="true"
                className="absolute top-4 bottom-0 left-1.25 w-px bg-hairline"
              />
            )}
            <span
              aria-hidden="true"
              className={cn(
                'mt-1.5 size-2.75 shrink-0 rounded-full border-2',
                latest ? 'border-accent bg-accent' : 'border-hairline bg-surface-1',
              )}
            />
            <div className="flex flex-col gap-1 text-sm">
              <p>
                <span className="font-semibold">{eventTitle(event)}</span>{' '}
                <span className="text-fg-muted">{byWhom(event.actorRole, viewer)}</span>
              </p>
              <time className="text-meta text-fg-muted" dateTime={event.createdAt}>
                {formatDateTime(event.createdAt)}
              </time>
              {event.toStatus === S.EXPIRED && (
                <p className="text-fg-muted">No answer within 24 hours. Nothing was charged.</p>
              )}
              {event.note && <p className="text-fg-muted">“{event.note}”</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
