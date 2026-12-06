import { DEALER_VEHICLE_TRANSITIONS, VEHICLE_STATUSES, vehicleTitle } from '@autolink/shared';
import { useState } from 'react';
import { useNavigate } from 'react-router';

import { Button, Modal, useToast } from '../../components/ui/index.js';
import { errorMessage } from '../../lib/api.js';
import { messageWithDetails } from '../../lib/formErrors.js';
import { useChangeVehicleStatus, useDuplicateVehicle } from './useFleet.js';

const { ACTIVE, PAUSED, ARCHIVED } = VEHICLE_STATUSES;

/**
 * The status buttons a car gets. Archived cars are restored as paused (still hidden),
 * then activated, so nothing goes live by surprise.
 * @param {string} status
 * @returns {{ to: string, label: string, done: string }[]}
 */
export function statusActions(status) {
  const allowed = DEALER_VEHICLE_TRANSITIONS[status] ?? [];
  if (status === ARCHIVED) {
    return allowed.includes(PAUSED)
      ? [{ to: PAUSED, label: 'Unarchive', done: 'unarchived and paused' }]
      : [];
  }
  const actions = {
    [ACTIVE]: { label: 'Activate', done: 'live again' },
    [PAUSED]: { label: 'Pause', done: 'paused' },
    [ARCHIVED]: { label: 'Archive', done: 'archived' },
  };
  return allowed.map((to) => ({ to, ...actions[to] }));
}

/**
 * Edit, duplicate and status buttons for one fleet row.
 * @param {{ vehicle: Record<string, any> }} props
 */
export function FleetRowActions({ vehicle }) {
  const navigate = useNavigate();
  const toast = useToast();
  const changeStatus = useChangeVehicleStatus();
  const duplicate = useDuplicateVehicle();
  const [confirmArchive, setConfirmArchive] = useState(false);
  const title = vehicleTitle(vehicle);
  const tid = (action) => `fleet-${action}-${vehicle.id}`;

  const setStatus = ({ to, done }) => {
    changeStatus.mutate(
      { id: vehicle.id, status: to },
      {
        onSuccess: () => toast.success(`${title} is ${done}.`),
        onError: (error) => toast.error(messageWithDetails(error)),
        onSettled: () => setConfirmArchive(false),
      },
    );
  };

  const onDuplicate = () =>
    duplicate.mutate(vehicle.id, {
      onSuccess: ({ vehicle: copy }) => {
        toast.success('Copied as a draft. Check the details, then add photos.');
        navigate(`/dealer/fleet/${copy.id}/edit`);
      },
      onError: (error) => toast.error(errorMessage(error)),
    });

  const editable = vehicle.status !== ARCHIVED;
  return (
    <div className="flex flex-wrap justify-end gap-2">
      {editable && (
        <Button
          variant="secondary"
          size="sm"
          to={`/dealer/fleet/${vehicle.id}/edit`}
          data-testid={tid('edit')}
        >
          {vehicle.status === VEHICLE_STATUSES.DRAFT ? 'Continue' : 'Edit'}
        </Button>
      )}
      <Button
        variant="ghost"
        size="sm"
        loading={duplicate.isPending}
        onClick={onDuplicate}
        data-testid={tid('duplicate')}
      >
        Duplicate
      </Button>
      {statusActions(vehicle.status).map((action) => (
        <Button
          key={action.to}
          variant={action.to === ARCHIVED ? 'danger' : 'ghost'}
          size="sm"
          loading={changeStatus.isPending && changeStatus.variables?.status === action.to}
          onClick={() => (action.to === ARCHIVED ? setConfirmArchive(true) : setStatus(action))}
          data-testid={tid(`status-${action.to}`)}
        >
          {action.label}
        </Button>
      ))}
      <Modal
        open={confirmArchive}
        onClose={() => setConfirmArchive(false)}
        title="Archive this car?"
        description={`${title} will be hidden from customers. You can unarchive it later.`}
        data-testid={tid('archive-dialog')}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setConfirmArchive(false)}
              data-testid={tid('archive-cancel')}
            >
              Keep it
            </Button>
            <Button
              variant="danger"
              loading={changeStatus.isPending}
              onClick={() => setStatus({ to: ARCHIVED, done: 'archived' })}
              data-testid={tid('archive-confirm')}
            >
              Archive car
            </Button>
          </>
        }
      />
    </div>
  );
}
