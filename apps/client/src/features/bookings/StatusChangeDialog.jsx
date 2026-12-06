import {
  BOOKING_STATUSES as S,
  bookingStatusChangeSchema,
  extraKmCharge,
  formatPKR,
  PAYMENT_METHODS,
  reasonSchema,
} from '@autolink/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { Button, FormAlert, Input, Modal, Textarea } from '../../components/ui/index.js';
import { applyServerErrors } from '../../lib/formErrors.js';
import { toNumberOrUndefined } from '../../lib/formValues.js';

const FIELDS = ['reason', 'odometer'];
const blankToUndefined = (value) =>
  typeof value === 'string' && !value.trim() ? undefined : value;

/** Title and explanation per move, so the dialog says what will happen. */
const DIALOG_COPY = {
  [S.ACTIVE]: {
    title: 'Mark picked up',
    description: 'Record the odometer as the customer drives off.',
  },
  [S.COMPLETED]: {
    title: 'Mark returned',
    description: 'Record the odometer at return. Kilometres over the allowance are charged.',
  },
};

function copyFor(booking, action) {
  const byCard = booking.paymentMethod === PAYMENT_METHODS.CARD;
  if (action.to === S.DECLINED) {
    return {
      title: 'Decline this request?',
      description: byCard
        ? 'The customer sees your reason, and the hold on their card is released.'
        : 'The customer sees your reason.',
    };
  }
  if (action.to !== S.CANCELLED) return DIALOG_COPY[action.to];
  return {
    title: booking.status === S.PENDING ? 'Cancel this request?' : 'Cancel this booking?',
    description: action.needsReason
      ? `The customer sees your reason.${byCard ? ' Their card payment is refunded in full.' : ''}`
      : `Cancelling is free now.${byCard ? ' Your card payment is refunded in full.' : ''}`,
  };
}

/** @param {{ action: import('./bookingActions.js').BookingAction }} param */
function schemaFor({ needsReason, needsOdometer }) {
  return z.object({
    reason: needsReason
      ? reasonSchema
      : z.preprocess(blankToUndefined, bookingStatusChangeSchema.shape.reason),
    ...(needsOdometer && { odometer: bookingStatusChangeSchema.shape.odometer.unwrap() }),
  });
}

/** Live extra-km preview while the dealer types the return reading. */
function ExtraKmPreview({ booking, odometer }) {
  if (!Number.isInteger(odometer) || odometer < booking.startOdometer) return null;
  const { days, kmPerDay, extraKmFee } = booking.price;
  const charge = extraKmCharge({
    startOdometer: booking.startOdometer,
    endOdometer: odometer,
    kmPerDay,
    days,
    extraKmFee,
  });
  const driven = odometer - booking.startOdometer;
  return (
    <p className="text-sm" data-testid="status-extra-km">
      {driven.toLocaleString('en-PK')} km driven of {(kmPerDay * days).toLocaleString('en-PK')}{' '}
      included.{' '}
      <strong>{charge > 0 ? `Extra-km charge ${formatPKR(charge)}` : 'No extra-km charge'}</strong>
    </p>
  );
}

/**
 * Asks for what a move needs (reason, odometer) and sends it.
 * @param {{ booking: Record<string, any>, action: import('./bookingActions.js').BookingAction,
 *   onClose: () => void, onSubmit: (change: object, handlers: { onError: Function }) => void,
 *   pending: boolean }} props
 */
export function StatusChangeDialog({ booking, action, onClose, onSubmit, pending }) {
  const [formError, setFormError] = useState(null);
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schemaFor(action)), defaultValues: { reason: '' } });
  const copy = copyFor(booking, action);
  const odometer = useWatch({ control, name: 'odometer' });

  const submit = handleSubmit((values) => {
    setFormError(null);
    onSubmit(
      { to: action.to, ...values },
      { onError: (error) => setFormError(applyServerErrors(error, setError, FIELDS)) },
    );
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={copy.title}
      description={copy.description}
      data-testid="status-dialog"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} data-testid="status-dialog-close">
            Go back
          </Button>
          <Button
            type="submit"
            form="status-form"
            variant={action.variant === 'danger' ? 'danger' : 'primary'}
            loading={pending}
            data-testid="status-dialog-submit"
          >
            {action.label}
          </Button>
        </>
      }
    >
      <form id="status-form" noValidate onSubmit={submit} className="flex flex-col gap-5">
        <FormAlert message={formError} testId="status-dialog-error" />
        {action.needsOdometer && (
          <>
            <Input
              label="Odometer (km)"
              inputMode="numeric"
              autoComplete="off"
              error={errors.odometer?.message}
              hint={
                action.to === S.COMPLETED
                  ? `At pickup: ${booking.startOdometer.toLocaleString('en-PK')} km`
                  : undefined
              }
              data-testid="status-odometer"
              {...register('odometer', { setValueAs: toNumberOrUndefined })}
            />
            {action.to === S.COMPLETED && <ExtraKmPreview booking={booking} odometer={odometer} />}
          </>
        )}
        {(action.needsReason || action.to === S.CANCELLED) && (
          <Textarea
            label={action.needsReason ? 'Reason' : 'Reason (optional)'}
            rows={3}
            error={errors.reason?.message}
            data-testid="status-reason"
            {...register('reason')}
          />
        )}
      </form>
    </Modal>
  );
}
