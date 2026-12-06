import { blackoutSchema, LIMITS, todayInKarachi } from '@autolink/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { Button, FormAlert, Input, Textarea, useToast } from '../../components/ui/index.js';
import { applyServerErrors } from '../../lib/formErrors.js';
import { useCreateBlock } from './useDashboard.js';

const FIELDS = ['startDate', 'endDate', 'reason'];

/**
 * Block dates on one car (PRD 5.11): 1-90 days from today, not over a booking.
 * The server's 409 (booking or another blackout in the way) shows as written.
 * @param {{ vehicleId: string, initial?: { startDate?: string, endDate?: string },
 *   onDone?: () => void, onCancel?: () => void, testId: string }} props
 */
export function BlackoutForm({ vehicleId, initial, onDone, onCancel, testId }) {
  const toast = useToast();
  const create = useCreateBlock();
  const [formError, setFormError] = useState(null);
  const today = todayInKarachi();
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(blackoutSchema),
    defaultValues: {
      startDate: initial?.startDate ?? '',
      endDate: initial?.endDate ?? initial?.startDate ?? '',
      reason: '',
    },
  });

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    create.mutate(
      { vehicleId, ...values, reason: values.reason || undefined },
      {
        onSuccess: () => {
          toast.success('Dates blocked. Customers cannot book them.');
          reset({ startDate: '', endDate: '', reason: '' });
          onDone?.();
        },
        onError: (error) => setFormError(applyServerErrors(error, setError, FIELDS)),
      },
    );
  });

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4" data-testid={testId}>
      <FormAlert message={formError} testId={`${testId}-error`} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          id={`${testId}-start`}
          type="date"
          label="First day"
          min={today}
          error={errors.startDate?.message}
          data-testid={`${testId}-start`}
          {...register('startDate')}
        />
        <Input
          id={`${testId}-end`}
          type="date"
          label="Last day"
          min={today}
          error={errors.endDate?.message}
          data-testid={`${testId}-end`}
          {...register('endDate')}
        />
      </div>
      <Textarea
        id={`${testId}-reason`}
        label="Reason (optional)"
        hint={`Only you see this. Up to ${LIMITS.BLACKOUT_REASON_MAX} characters.`}
        rows={2}
        maxLength={LIMITS.BLACKOUT_REASON_MAX}
        error={errors.reason?.message}
        data-testid={`${testId}-reason`}
        {...register('reason')}
      />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={create.isPending} data-testid={`${testId}-submit`}>
          Block dates
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel} data-testid={`${testId}-cancel`}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
