import { ROLES } from '@autolink/shared';
import { Bell, BellOff } from 'lucide-react';
import { useRef, useState } from 'react';

import { Button, IconButton, Popover, Skeleton } from '../../components/ui/index.js';
import { NotificationItem } from './NotificationItem.jsx';
import {
  useMarkAllRead,
  useMarkRead,
  useNotifications,
  useUnreadCount,
} from './useNotifications.js';

const LATEST = 5;
/** Above this the badge shows "9+". */
const BADGE_MAX = 9;

/** Where "See all" goes for each role that has notifications. */
export const NOTIFICATIONS_PAGE = Object.freeze({
  [ROLES.CUSTOMER]: '/notifications',
  [ROLES.DEALER]: '/dealer/notifications',
});

function LatestList({ latest, onOpen }) {
  if (latest.isPending) {
    return (
      <div className="flex flex-col gap-2" aria-busy="true">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    );
  }
  if (latest.isError) {
    return <p className="text-sm text-fg-muted">We could not load your notifications.</p>;
  }
  if (latest.data.items.length === 0) {
    return (
      <p
        className="flex items-center gap-2 text-sm text-fg-muted"
        data-testid="notifications-latest-empty"
      >
        <BellOff aria-hidden="true" className="size-4" />
        Nothing yet. Updates about your bookings appear here.
      </p>
    );
  }
  return (
    <ul className="-mx-3 flex max-h-96 flex-col overflow-y-auto" data-testid="notifications-latest">
      {latest.data.items.map((notification) => (
        <NotificationItem
          key={notification.id}
          notification={notification}
          onOpen={onOpen}
          compact
        />
      ))}
    </ul>
  );
}

/**
 * Header bell (PRD 5.13): unread badge polled every 30 s; opens the latest five
 * with "Mark all read" and a link to the full page.
 * @param {{ role: string }} props
 */
export function NotificationBell({ role }) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef(null);
  const unread = useUnreadCount(true).data ?? 0;
  const latest = useNotifications(1, LATEST, { enabled: open });
  const markRead = useMarkRead();
  const markAllRead = useMarkAllRead();
  const close = () => setOpen(false);

  const onOpen = (notification) => {
    if (notification.readAt === null) markRead.mutate(notification.id);
    close();
  };
  const label = unread > 0 ? `Notifications, ${unread} unread` : 'Notifications';

  return (
    <div className="relative">
      <IconButton
        ref={anchorRef}
        label={label}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="relative"
        data-testid="header-notifications"
      >
        <Bell aria-hidden="true" />
        {unread > 0 && (
          <span
            aria-hidden="true"
            className="absolute top-1.5 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-meta leading-none font-bold text-on-accent tabular"
            data-testid="header-notifications-badge"
          >
            {unread > BADGE_MAX ? `${BADGE_MAX}+` : unread}
          </span>
        )}
      </IconButton>
      <Popover
        open={open}
        onClose={close}
        anchorRef={anchorRef}
        title="Notifications"
        align="end"
        panelClassName="w-96"
        testId="notifications-panel"
        footer={
          <>
            {unread > 0 && (
              <Button
                variant="ghost"
                size="sm"
                loading={markAllRead.isPending}
                onClick={() => markAllRead.mutate()}
                data-testid="notifications-read-all"
              >
                Mark all read
              </Button>
            )}
            <Button
              to={NOTIFICATIONS_PAGE[role]}
              variant="secondary"
              size="sm"
              onClick={close}
              data-testid="notifications-see-all"
            >
              See all
            </Button>
          </>
        }
      >
        <LatestList latest={latest} onOpen={onOpen} />
      </Popover>
    </div>
  );
}
