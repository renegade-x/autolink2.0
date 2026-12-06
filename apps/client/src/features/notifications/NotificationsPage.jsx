import { Bell, CheckCheck } from 'lucide-react';

import {
  Button,
  EmptyState,
  ErrorState,
  LoadingRegion,
  PageHeader,
  Pagination,
  Skeleton,
  useToast,
} from '../../components/ui/index.js';
import { errorMessage } from '../../lib/api.js';
import { cn } from '../../lib/cn.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { pageFromParam, useUrlParams } from '../../lib/useUrlParams.js';
import { NotificationItem } from './NotificationItem.jsx';
import { useMarkAllRead, useMarkRead, useNotifications } from './useNotifications.js';

const PAGE_SIZE = 20;

function ListBody({ list, onOpen }) {
  if (list.isPending) {
    return (
      <LoadingRegion label="Loading notifications" className="flex flex-col gap-3">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-20 w-full" />
        ))}
      </LoadingRegion>
    );
  }
  if (list.isError) return <ErrorState onRetry={list.refetch} testId="notifications-error" />;
  if (list.data.total === 0) {
    return (
      <EmptyState
        icon={Bell}
        title="You are all caught up"
        description="Updates about your bookings appear here."
        data-testid="notifications-empty"
      />
    );
  }
  return (
    <ul className="flex flex-col gap-2" data-testid="notifications-list">
      {list.data.items.map((notification) => (
        <NotificationItem key={notification.id} notification={notification} onOpen={onOpen} />
      ))}
    </ul>
  );
}

/**
 * Every notification, newest first, for customers (/notifications) and dealers
 * (/dealer/notifications). The page number lives in the URL.
 * @param {{ inDashboard?: boolean }} props
 */
export function NotificationsPage({ inDashboard = false }) {
  useDocumentTitle('Notifications');
  const toast = useToast();
  const [params, update] = useUrlParams();
  const page = pageFromParam(params.get('page'));
  const list = useNotifications(page, PAGE_SIZE);
  const markRead = useMarkRead();
  const markAllRead = useMarkAllRead();
  const unread = list.data?.unread ?? 0;
  const pageCount = list.data ? Math.ceil(list.data.total / PAGE_SIZE) : 0;

  const readAll = () =>
    markAllRead.mutate(undefined, {
      onSuccess: () => toast.success('All notifications marked read.'),
      onError: (error) => toast.error(errorMessage(error)),
    });

  return (
    <div
      className={cn(
        'flex w-full flex-col gap-8 px-5 py-8 md:px-8',
        inDashboard ? 'md:py-10' : 'mx-auto max-w-content md:py-12',
      )}
      data-testid="notifications-page"
    >
      <PageHeader
        eyebrow={inDashboard ? 'Dealer dashboard' : undefined}
        title="Notifications"
        description={unread > 0 ? `${unread} unread` : undefined}
        actions={
          unread > 0 && (
            <Button
              variant="secondary"
              loading={markAllRead.isPending}
              onClick={readAll}
              data-testid="notifications-page-read-all"
            >
              <CheckCheck aria-hidden="true" className="size-4" />
              Mark all read
            </Button>
          )
        }
      />
      <div className="flex max-w-prose flex-col gap-6">
        <ListBody
          list={list}
          onOpen={(notification) => {
            if (notification.readAt === null) markRead.mutate(notification.id);
          }}
        />
        {pageCount > 1 && (
          <Pagination
            page={page}
            pageCount={pageCount}
            onChange={(next) => update({ page: next === 1 ? null : next })}
            testIdPrefix="notifications-pages"
            className="self-center"
          />
        )}
      </div>
    </div>
  );
}

/** /dealer/notifications inside the dealer shell. */
export const DealerNotificationsPage = () => <NotificationsPage inDashboard />;
