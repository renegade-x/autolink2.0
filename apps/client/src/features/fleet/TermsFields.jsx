import { DRIVER_OPTION_LABELS, DRIVER_OPTIONS, optionsFrom } from '@autolink/shared';
import { Controller, useWatch } from 'react-hook-form';

import { Input, SegmentedControl, Select, Switch } from '../../components/ui/index.js';
import { toNumberOrUndefined } from '../../lib/formValues.js';

const NEEDS_FEE = new Set([DRIVER_OPTIONS.DRIVER, DRIVER_OPTIONS.BOTH]);
const toNumberOrNull = (value) => toNumberOrUndefined(value) ?? null;

const INSTANT_OPTIONS = [
  { value: 'true', label: 'Instant book' },
  { value: 'false', label: 'Request to book' },
];
const toBooleanOrNull = (value) => (value === '' || value == null ? null : value === 'true');

/**
 * Terms of a car (PRD 5.3, 5.7): driver option and fee, discounts, deposit, km and
 * instant book. In "defaults" mode every field can be left empty (no default).
 * @param {{ form: import('react-hook-form').UseFormReturn<any>, prefix?: string,
 *   errors?: Record<string, any>, mode?: 'vehicle' | 'defaults', testIdPrefix: string }} props
 */
export function TermsFields({ form, prefix = '', errors = {}, mode = 'vehicle', testIdPrefix }) {
  const { register, control } = form;
  const defaults = mode === 'defaults';
  const name = (key) => `${prefix}${key}`;
  const number = { setValueAs: defaults ? toNumberOrNull : toNumberOrUndefined };
  const driverOption = useWatch({ control, name: name('driverOption') });
  const tid = (key) => `${testIdPrefix}-${key}`;
  const driverOptions = [
    ...(defaults ? [{ value: '', label: 'No default' }] : []),
    ...optionsFrom(DRIVER_OPTION_LABELS),
  ];

  return (
    <div className="flex flex-col gap-5">
      <Controller
        name={name('driverOption')}
        control={control}
        render={({ field }) => (
          <SegmentedControl
            label="Rental type"
            name={tid('driver-option')}
            options={driverOptions}
            value={field.value ?? ''}
            onChange={(value) => field.onChange(value === '' ? null : value)}
            data-testid={tid('driver-option')}
          />
        )}
      />
      {errors.driverOption && (
        <p role="alert" className="-mt-3 text-meta text-danger">
          {errors.driverOption.message}
        </p>
      )}
      {NEEDS_FEE.has(driverOption) && (
        <Input
          label="Driver fee per day (Rs)"
          type="number"
          inputMode="numeric"
          hint="Added to each day booked with a driver."
          error={errors.driverFeePerDay?.message}
          data-testid={tid('driver-fee')}
          {...register(name('driverFeePerDay'), number)}
        />
      )}
      <div className="grid gap-5 md:grid-cols-2">
        <Input
          label="Weekly discount (%)"
          type="number"
          inputMode="numeric"
          hint="For trips of 7 days or more."
          error={errors.weeklyDiscountPct?.message}
          data-testid={tid('weekly-discount')}
          {...register(name('weeklyDiscountPct'), number)}
        />
        <Input
          label="Monthly discount (%)"
          type="number"
          inputMode="numeric"
          hint="For trips of 28 days or more."
          error={errors.monthlyDiscountPct?.message}
          data-testid={tid('monthly-discount')}
          {...register(name('monthlyDiscountPct'), number)}
        />
        <Input
          label="Security deposit (Rs)"
          type="number"
          inputMode="numeric"
          hint="Held at pickup and returned after the trip."
          error={errors.depositAmount?.message}
          data-testid={tid('deposit')}
          {...register(name('depositAmount'), number)}
        />
        <Input
          label="Km included per day"
          type="number"
          inputMode="numeric"
          error={errors.kmPerDay?.message}
          data-testid={tid('km-per-day')}
          {...register(name('kmPerDay'), number)}
        />
        <Input
          label="Extra-km fee (Rs per km)"
          type="number"
          inputMode="numeric"
          error={errors.extraKmFee?.message}
          data-testid={tid('extra-km-fee')}
          {...register(name('extraKmFee'), number)}
        />
        {defaults && (
          <Select
            label="Booking type"
            placeholder="No default"
            options={INSTANT_OPTIONS}
            error={errors.instantBook?.message}
            data-testid={tid('instant-book')}
            {...register(name('instantBook'), { setValueAs: toBooleanOrNull })}
          />
        )}
      </div>
      {!defaults && (
        <Switch
          label="Instant book: confirm bookings without waiting for me"
          data-testid={tid('instant-book')}
          {...register(name('instantBook'))}
        />
      )}
    </div>
  );
}
