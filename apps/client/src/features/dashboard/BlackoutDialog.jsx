import { formatDays, formatRange, daysInclusive, vehicleTitle } from '@autolink/shared';
import { useState } from 'react';

import { Button, FormAlert, Modal, useToast } from '../../components/ui/index.js';
import { errorMessage } from '../../lib/api.js';
import { BlackoutForm } from './BlackoutForm.jsx';
import { useDeleteBlock } from './useDashboard.js';

/** An existing blackout: its dates, reason and a way to remove it. */
function BlackoutDetails({ vehicle, block, onClose }) {
  const toast = useToast();
  const remove = useDeleteBlock();
  const [error, setError] = useState(null);
  const onRemove = () => {
    setError(null);
    remove.mutate(
      { vehicleId: vehicle.id, blockId: block.id },
      {
        onSuccess: () => {
          toast.success('Dates unblocked. Customers can book them again.');
          onClose();
        },
        onError: (problem) => setError(errorMessage(problem)),
      },
    );
  };
  return (
    <div className="flex flex-col gap-4" data-testid="blackout-details">
      <FormAlert message={error} testId="blackout-remove-error" />
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        <dt className="text-fg-muted">Dates</dt>
        <dd className="tabular" data-testid="blackout-details-dates">
          {formatRange(block.startDate, block.endDate)} ·{' '}
          {formatDays(daysInclusive(block.startDate, block.endDate))}
        </dd>
        <dt className="text-fg-muted">Reason</dt>
        <dd>{block.reason || 'None given'}</dd>
      </dl>
      <div className="flex flex-wrap gap-3">
        <Button
          variant="danger"
          loading={remove.isPending}
          onClick={onRemove}
          data-testid="blackout-remove"
        >
          Unblock dates
        </Button>
        <Button variant="ghost" onClick={onClose} data-testid="blackout-close">
          Close
        </Button>
      </div>
    </div>
  );
}

/**
 * Calendar dialog: block a chosen range on a car, or view and remove a blackout.
 * @param {{ state: null | { vehicle: any, range?: { from: string, to: string }, block?: any },
 *   onClose: () => void }} props
 */
export function BlackoutDialog({ state, onClose }) {
  const vehicle = state?.vehicle;
  return (
    <Modal
      open={Boolean(state)}
      onClose={onClose}
      title={state?.block ? 'Blocked dates' : 'Block dates'}
      description={vehicle ? vehicleTitle(vehicle) : undefined}
      data-testid="blackout-dialog"
    >
      {state?.block && <BlackoutDetails vehicle={vehicle} block={state.block} onClose={onClose} />}
      {state && !state.block && (
        <BlackoutForm
          key={`${vehicle.id}-${state.range.from}-${state.range.to}`}
          vehicleId={vehicle.id}
          initial={{ startDate: state.range.from, endDate: state.range.to }}
          onDone={onClose}
          onCancel={onClose}
          testId="calendar-blackout-form"
        />
      )}
    </Modal>
  );
}
