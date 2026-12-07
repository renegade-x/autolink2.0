import { USER_STATUS, VEHICLE_STATUSES } from '@autolink/shared';

import { ErrorState, PageHeader, Skeleton, StatCard } from '../../components/ui/index.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { useAdminUsers, useAdminVehicles } from './useAdmin.js';

/** Only the totals are needed, so each count asks for one row. */
const COUNT = { page: 1, pageSize: 1 };

function Count({ query, label, to, testId }) {
  if (query.isPending) return <Skeleton className="h-28 w-full" />;
  return <StatCard label={label} value={query.data.total} to={to} testId={testId} />;
}

/** Admin landing: account and listing counts, each opening the filtered list. */
export function AdminOverviewPage() {
  useDocumentTitle('Admin panel');
  const cards = [
    {
      query: useAdminUsers(COUNT),
      label: 'Accounts',
      to: '/admin/users',
      testId: 'admin-count-users',
    },
    {
      query: useAdminUsers({ ...COUNT, status: USER_STATUS.SUSPENDED }),
      label: 'Suspended',
      to: `/admin/users?status=${USER_STATUS.SUSPENDED}`,
      testId: 'admin-count-suspended',
    },
    {
      query: useAdminVehicles({ ...COUNT, status: VEHICLE_STATUSES.ACTIVE }),
      label: 'Live listings',
      to: `/admin/listings?status=${VEHICLE_STATUSES.ACTIVE}`,
      testId: 'admin-count-live',
    },
    {
      query: useAdminVehicles({ ...COUNT, status: VEHICLE_STATUSES.REMOVED }),
      label: 'Removed listings',
      to: `/admin/listings?status=${VEHICLE_STATUSES.REMOVED}`,
      testId: 'admin-count-removed',
    },
  ];
  const failed = cards.filter((c) => c.query.isError);

  return (
    <div
      className="flex flex-col gap-8 px-5 py-8 md:px-8 md:py-10"
      data-testid="admin-overview-page"
    >
      <PageHeader eyebrow="Admin panel" title="Overview" />
      {failed.length > 0 ? (
        <ErrorState
          onRetry={() => failed.forEach((c) => c.query.refetch())}
          testId="admin-overview-error"
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map(({ query, ...card }) => (
            <Count key={card.testId} query={query} {...card} />
          ))}
        </div>
      )}
    </div>
  );
}
