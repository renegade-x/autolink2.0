import { VEHICLE_STATUSES } from '@autolink/shared';
import { Car, Plus } from 'lucide-react';
import { useSearchParams } from 'react-router';

import {
  Button,
  EmptyState,
  ErrorState,
  LoadingRegion,
  PageHeader,
  Pagination,
  Skeleton,
  Tabs,
} from '../../components/ui/index.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { FleetTable } from './FleetTable.jsx';
import { useFleet } from './useFleet.js';

const PAGE_SIZE = 12;
const { DRAFT, ACTIVE, PAUSED, ARCHIVED } = VEHICLE_STATUSES;
const STATUS_TABS = [
  { id: 'all', label: 'All' },
  { id: ACTIVE, label: 'Live' },
  { id: DRAFT, label: 'Drafts' },
  { id: PAUSED, label: 'Paused' },
  { id: ARCHIVED, label: 'Archived' },
];

const addCarButton = (
  <Button to="/dealer/fleet/new" data-testid="fleet-add">
    <Plus aria-hidden="true" className="size-4" />
    Add a car
  </Button>
);

/** Rows shaped like the table while the first page loads. */
function FleetSkeleton() {
  return (
    <LoadingRegion label="Loading your cars" className="flex flex-col gap-3">
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-16 w-full" />
      ))}
    </LoadingRegion>
  );
}

function FleetBody({ fleet, status, onAdd }) {
  if (fleet.isPending) return <FleetSkeleton />;
  if (fleet.isError) return <ErrorState onRetry={fleet.refetch} testId="fleet-error" />;
  if (fleet.data.total === 0) {
    return status ? (
      <EmptyState
        icon={Car}
        title="No cars here"
        description="No cars have this status right now."
      />
    ) : (
      <EmptyState
        icon={Car}
        title="No cars listed yet"
        description="Add your first car with its price, terms and rules."
        action={onAdd}
        data-testid="fleet-empty"
      />
    );
  }
  return <FleetTable vehicles={fleet.data.items} />;
}

/** Dashboard Fleet (PRD 5.11): status tabs, table, pages. Filters live in the URL. */
export function FleetPage() {
  useDocumentTitle('Fleet');
  const [params, setParams] = useSearchParams();
  const status = STATUS_TABS.some((t) => t.id === params.get('status'))
    ? params.get('status')
    : undefined;
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);
  const fleet = useFleet({ page, pageSize: PAGE_SIZE, status });
  const pageCount = fleet.data ? Math.ceil(fleet.data.total / PAGE_SIZE) : 0;

  const update = (next) =>
    setParams((current) => {
      const merged = new URLSearchParams(current);
      Object.entries(next).forEach(([key, value]) =>
        value ? merged.set(key, String(value)) : merged.delete(key),
      );
      return merged;
    });

  return (
    <div className="flex flex-col gap-8 px-5 py-8 md:px-8 md:py-10" data-testid="fleet-page">
      <PageHeader eyebrow="Dealer dashboard" title="Fleet" actions={addCarButton} />
      <Tabs
        label="Filter cars by status"
        tabs={STATUS_TABS}
        value={status ?? 'all'}
        onChange={(id) => update({ status: id === 'all' ? null : id, page: null })}
        testIdPrefix="fleet-tab"
      >
        <div className="flex flex-col gap-6">
          <FleetBody fleet={fleet} status={status} onAdd={addCarButton} />
          {pageCount > 1 && (
            <Pagination
              page={page}
              pageCount={pageCount}
              onChange={(next) => update({ page: next === 1 ? null : next })}
              testIdPrefix="fleet-page"
              className="self-center"
            />
          )}
        </div>
      </Tabs>
    </div>
  );
}
