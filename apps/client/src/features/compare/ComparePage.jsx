import { LIMITS } from '@autolink/shared';
import { GitCompareArrows } from 'lucide-react';

import {
  Button,
  EmptyState,
  ErrorState,
  LoadingRegion,
  PageHeader,
  Skeleton,
  Switch,
} from '../../components/ui/index.js';
import { isApiError } from '../../lib/api.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { useUrlParams } from '../../lib/useUrlParams.js';
import { COMPARE_MIN, useCompare } from './CompareContext.jsx';
import { CompareTable } from './CompareTable.jsx';
import { useCompareVehicles } from './useCompareVehicles.js';

/** The ids in the link, in order, without blanks. */
const idsFromParam = (value) => (value ?? '').split(',').filter(Boolean);

function Unavailable({ title, description, testId }) {
  return (
    <EmptyState
      icon={GitCompareArrows}
      title={title}
      description={description}
      action={
        <Button to="/cars" data-testid={`${testId}-find`}>
          Find cars
        </Button>
      }
      data-testid={testId}
    />
  );
}

function CompareBody({ ids, query, differencesOnly, onRemove }) {
  if (ids.length < COMPARE_MIN) {
    return (
      <Unavailable
        title="Pick two or three cars to compare"
        description="Tick Compare on the cars you like in the search results."
        testId="compare-too-few"
      />
    );
  }
  if (query.isPending) {
    return (
      <LoadingRegion label="Loading cars" className="grid grid-cols-3 gap-4">
        {ids.map((id) => (
          <Skeleton key={id} className="aspect-16/10" />
        ))}
      </LoadingRegion>
    );
  }
  if (query.isError) {
    if (isApiError(query.error) && query.error.status === 422) {
      return (
        <Unavailable
          title="This compare link does not work"
          description={`A link can hold ${LIMITS.COMPARE.min} to ${LIMITS.COMPARE.max} different cars.`}
          testId="compare-invalid"
        />
      );
    }
    return <ErrorState onRetry={query.refetch} testId="compare-error" />;
  }
  const { vehicles, missing } = query.data;
  return (
    <div className="flex flex-col gap-6">
      {missing.length > 0 && (
        <p
          role="status"
          className="rounded-sm border border-hairline bg-surface-1 p-3 text-sm text-fg-muted"
          data-testid="compare-missing"
        >
          {missing.length === 1
            ? 'One car in this link is'
            : `${missing.length} cars in this link are`}{' '}
          no longer available.
        </p>
      )}
      {vehicles.length === 0 ? (
        <Unavailable
          title="These cars are no longer available"
          description="Search again to find similar cars."
          testId="compare-none-left"
        />
      ) : (
        <CompareTable cars={vehicles} differencesOnly={differencesOnly} onRemove={onRemove} />
      )}
    </div>
  );
}

/**
 * /compare?ids=a,b,c: two or three cars side by side. Everything lives in the
 * URL, so a shared link opens the same comparison in any browser.
 */
export function ComparePage() {
  useDocumentTitle('Compare cars');
  const [params, update] = useUrlParams();
  const ids = idsFromParam(params.get('ids'));
  const differencesOnly = params.get('diff') === '1';
  const query = useCompareVehicles(ids);
  const { remove } = useCompare();

  const onRemove = (id) => {
    remove(id);
    const rest = ids.filter((other) => other !== id);
    update({ ids: rest.length > 0 ? rest.join(',') : null });
  };

  return (
    <div
      className="mx-auto flex w-full max-w-content flex-col gap-8 px-5 py-8 md:px-8 md:py-12"
      data-testid="compare-page"
    >
      <PageHeader
        title="Compare cars"
        description="The best value in each row is highlighted."
        actions={
          <Switch
            label="Show differences only"
            name="differencesOnly"
            checked={differencesOnly}
            onChange={(event) => update({ diff: event.target.checked ? '1' : null })}
            data-testid="compare-differences"
          />
        }
      />
      <CompareBody ids={ids} query={query} differencesOnly={differencesOnly} onRemove={onRemove} />
    </div>
  );
}
