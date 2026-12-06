import { daysInclusive, formatDays, formatRange } from '@autolink/shared';
import { CalendarX } from 'lucide-react';

import { Button, ErrorState, Skeleton, useToast } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/api.js';
import { BlackoutForm } from '../../dashboard/BlackoutForm.jsx';
import { useDeleteBlock, useVehicleBlocks } from '../../dashboard/useDashboard.js';

function BlockRow({ vehicleId, block }) {
  const toast = useToast();
  const remove = useDeleteBlock();
  const onRemove = () =>
    remove.mutate(
      { vehicleId, blockId: block.id },
      {
        onSuccess: () => toast.success('Dates unblocked.'),
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  return (
    <li
      className="flex flex-wrap items-center justify-between gap-3 py-3"
      data-testid={`blackout-${block.id}`}
    >
      <div className="flex flex-col gap-1">
        <span className="font-semibold tabular">
          {formatRange(block.startDate, block.endDate)} ·{' '}
          {formatDays(daysInclusive(block.startDate, block.endDate))}
        </span>
        {block.reason && <span className="text-sm text-fg-muted">{block.reason}</span>}
      </div>
      <Button
        variant="ghost"
        size="sm"
        loading={remove.isPending}
        onClick={onRemove}
        data-testid={`blackout-${block.id}-remove`}
      >
        Unblock
      </Button>
    </li>
  );
}

/**
 * The car's blocked dates (servicing, personal use) and a form to add more.
 * @param {{ vehicleId: string }} props
 */
export function BlackoutList({ vehicleId }) {
  const blocks = useVehicleBlocks(vehicleId);
  return (
    <section className="flex flex-col gap-4" data-testid="vehicle-blackouts">
      <div className="flex flex-col gap-1">
        <h2 className="heading text-lg">Blocked dates</h2>
        <p className="text-sm text-fg-muted">
          Customers cannot book blocked dates. You cannot block dates that are already booked or
          requested.
        </p>
      </div>
      {blocks.isPending && <Skeleton className="h-16 w-full" />}
      {blocks.isError && <ErrorState onRetry={blocks.refetch} testId="vehicle-blackouts-error" />}
      {blocks.data &&
        (blocks.data.length === 0 ? (
          <p
            className="flex items-center gap-2 text-sm text-fg-muted"
            data-testid="vehicle-blackouts-empty"
          >
            <CalendarX aria-hidden="true" className="size-4" />
            No blocked dates. The car is available every day it is not booked.
          </p>
        ) : (
          <ul
            className="flex flex-col divide-y divide-hairline"
            data-testid="vehicle-blackouts-list"
          >
            {blocks.data.map((block) => (
              <BlockRow key={block.id} vehicleId={vehicleId} block={block} />
            ))}
          </ul>
        ))}
      <div className="rounded-md border border-hairline bg-surface-1 p-5">
        <BlackoutForm vehicleId={vehicleId} testId="vehicle-blackout-form" />
      </div>
    </section>
  );
}
