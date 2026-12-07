import { VEHICLE_STATUSES, vehicleTitle } from '@autolink/shared';
import { useState } from 'react';

import { Button, Modal, useToast } from '../../components/ui/index.js';
import { errorMessage } from '../../lib/api.js';
import { useRemoveVehicle } from './useAdmin.js';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** What removal does to the car's bookings, for the confirm dialog. */
function consequence(openBookings) {
  if (openBookings === 0) return 'It has no pending or confirmed bookings.';
  if (openBookings === 1) {
    return '1 pending or confirmed booking will be cancelled, any card payment refunded and the customer told.';
  }
  return `${openBookings} pending or confirmed bookings will be cancelled, card payments refunded and the customers told.`;
}

/**
 * Remove one listing after a confirm that says what happens to its bookings.
 * @param {{ vehicle: Record<string, any> }} props
 */
export function RemoveListingAction({ vehicle }) {
  const toast = useToast();
  const remove = useRemoveVehicle();
  const [confirming, setConfirming] = useState(false);
  if (vehicle.status === VEHICLE_STATUSES.REMOVED) return null;

  const title = vehicleTitle(vehicle);
  const tid = (part) => `admin-listing-${part}-${vehicle.id}`;
  const onRemove = () =>
    remove.mutate(vehicle.id, {
      onSuccess: ({ cancelledBookings }) =>
        toast.success(
          cancelledBookings === 0
            ? `${title} is removed.`
            : `${title} is removed and ${plural(cancelledBookings, 'booking', 'bookings')} cancelled.`,
        ),
      onError: (error) => toast.error(errorMessage(error)),
      onSettled: () => setConfirming(false),
    });

  return (
    <>
      <Button
        variant="danger"
        size="sm"
        onClick={() => setConfirming(true)}
        data-testid={tid('remove')}
      >
        Remove
      </Button>
      <Modal
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Remove this listing?"
        description={`${title} from ${vehicle.dealership.businessName} leaves AutoLink for good and the dealer is told. ${consequence(vehicle.openBookings)}`}
        data-testid={tid('remove-dialog')}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setConfirming(false)}
              data-testid={tid('remove-cancel')}
            >
              Keep listing
            </Button>
            <Button
              variant="danger"
              loading={remove.isPending}
              onClick={onRemove}
              data-testid={tid('remove-confirm')}
            >
              Remove listing
            </Button>
          </>
        }
      />
    </>
  );
}
