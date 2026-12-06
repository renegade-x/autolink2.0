import { useState } from 'react';

import { Button, useToast } from '../../components/ui/index.js';
import { errorMessage } from '../../lib/api.js';
import { useNow } from '../../lib/useNow.js';
import { bookingActions } from './bookingActions.js';
import { StatusChangeDialog } from './StatusChangeDialog.jsx';
import { useChangeBookingStatus } from './useBookings.js';

const NOW_TICK_MS = 30_000;

/** Toast text after a move succeeds. */
const DONE_COPY = {
  confirmed: 'Request accepted.',
  declined: 'Request declined.',
  cancelled: 'Booking cancelled.',
  active: 'Marked picked up.',
  completed: 'Marked returned.',
};

/**
 * The buttons a customer or dealer has for a booking now. Moves that need input or
 * confirmation open a dialog; a button a time rule blocks is disabled with the reason.
 * @param {{ booking: Record<string, any>, actor: 'customer' | 'dealer', testId?: string }} props
 */
export function BookingActions({ booking, actor, testId = 'booking-actions' }) {
  const now = useNow(NOW_TICK_MS);
  const toast = useToast();
  const change = useChangeBookingStatus();
  const [open, setOpen] = useState(null);
  const actions = bookingActions(booking, actor, now);
  if (actions.length === 0) return null;
  // One line per distinct reason: an expired request blocks both Accept and Decline.
  const reasons = [...new Set(actions.map((action) => action.blockedReason).filter(Boolean))];
  const reasonId = (reason) => `${testId}-why-${reasons.indexOf(reason)}`;

  const send = (values, { onError } = {}) =>
    change.mutate(
      { id: booking.id, ...values },
      {
        onSuccess: () => {
          setOpen(null);
          toast.success(DONE_COPY[values.to]);
        },
        onError: (error) => (onError ? onError(error) : toast.error(errorMessage(error))),
      },
    );

  return (
    <div className="flex flex-col gap-3" data-testid={testId}>
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        {actions.map((action) => (
          <Button
            key={action.to}
            variant={action.variant}
            disabled={Boolean(action.blockedReason)}
            loading={change.isPending && !open && change.variables?.to === action.to}
            aria-describedby={action.blockedReason ? reasonId(action.blockedReason) : undefined}
            onClick={() => (action.confirm ? setOpen(action) : send({ to: action.to }))}
            data-testid={`${testId}-${action.to}`}
          >
            {action.label}
          </Button>
        ))}
      </div>
      {reasons.map((reason) => (
        <p
          key={reason}
          id={reasonId(reason)}
          className="text-sm text-fg-muted"
          data-testid={reasonId(reason)}
        >
          {reason}
        </p>
      ))}
      {open && (
        <StatusChangeDialog
          booking={booking}
          action={open}
          pending={change.isPending}
          onClose={() => setOpen(null)}
          onSubmit={send}
        />
      )}
    </div>
  );
}
