import { formatDateTime } from '@autolink/shared';
import { Link } from 'react-router';

import { cn } from '../../lib/cn.js';

/**
 * One notification: a link to what it is about. Unread ones carry a dot and a
 * visually hidden "Unread" so the state is not shown by colour alone.
 * @param {{ notification: { id: string, title: string, body: string, link: string,
 *   readAt: string | null, createdAt: string }, onOpen: (notification: object) => void,
 *   compact?: boolean }} props
 */
export function NotificationItem({ notification, onOpen, compact = false }) {
  const unread = notification.readAt === null;
  return (
    <li>
      <Link
        to={notification.link}
        onClick={() => onOpen(notification)}
        className={cn(
          'flex gap-3 rounded-sm px-3 py-3 hover:bg-surface-2',
          !compact && 'border border-hairline bg-surface-1 px-4 py-4',
        )}
        data-testid={`notification-${notification.id}`}
        data-unread={unread || undefined}
      >
        <span
          aria-hidden="true"
          className={cn(
            'mt-1.5 size-2 shrink-0 rounded-full',
            unread ? 'bg-accent' : 'bg-transparent',
          )}
        />
        <span className="flex min-w-0 flex-col gap-1">
          <span className={cn('text-sm', unread ? 'font-bold' : 'font-semibold')}>
            {unread && <span className="sr-only">Unread: </span>}
            {notification.title}
          </span>
          <span className={cn('text-sm text-fg-muted', compact && 'line-clamp-2')}>
            {notification.body}
          </span>
          <time className="text-meta text-fg-subtle" dateTime={notification.createdAt}>
            {formatDateTime(notification.createdAt)}
          </time>
        </span>
      </Link>
    </li>
  );
}
