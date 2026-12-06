import {
  CATEGORY_LABELS,
  CITIES,
  FUEL_LABELS,
  LIMITS,
  optionsFrom,
  TRANSMISSION_LABELS,
  vehicleBasicsSchema,
} from '@autolink/shared';

import { FormAlert, Input, Select, Textarea } from '../../../components/ui/index.js';
import { changedValues, numberField } from '../../../lib/formValues.js';
import { LeaveGuardDialog } from '../../../lib/useLeaveGuard.jsx';
import { useStepForm } from '../useStepForm.js';
import { BASICS_FIELDS, basicsToForm } from '../vehicleForm.js';
import { StepActions } from './StepActions.jsx';

const CATEGORY_OPTIONS = optionsFrom(CATEGORY_LABELS);
const TRANSMISSION_OPTIONS = optionsFrom(TRANSMISSION_LABELS);
const FUEL_OPTIONS = optionsFrom(FUEL_LABELS);
const CITY_OPTIONS = CITIES.map((city) => ({ value: city, label: city }));

/**
 * Step 1: what the car is and where it is picked up. A new car is created as a draft
 * on the first save; after that only changed fields are sent.
 * @param {{ vehicle?: Record<string, any>, prefill?: Record<string, any>,
 *   create: (values: any) => Promise<any>, update: (patch: any) => Promise<any>,
 *   onSaved: (vehicle: Record<string, any>) => void }} props
 */
export function BasicsStep({ vehicle, prefill, create, update, onSaved }) {
  const { form, formError, submit, guard, saving } = useStepForm({
    schema: vehicleBasicsSchema,
    defaultValues: basicsToForm(vehicle ?? prefill),
    fieldNames: BASICS_FIELDS,
    save: async (values, dirty) => {
      if (!vehicle) return create(values);
      const patch = changedValues(values, dirty);
      return Object.keys(patch).length > 0 ? update(patch) : { vehicle };
    },
    onSaved: ({ vehicle: saved }) => onSaved(saved),
  });
  const { register, formState } = form;
  const { errors } = formState;

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5" data-testid="vehicle-basics">
      <FormAlert message={formError} testId="vehicle-basics-error" />
      <div className="grid gap-5 md:grid-cols-2">
        <Input
          label="Make"
          hint="For example Toyota."
          error={errors.make?.message}
          data-testid="vehicle-make"
          {...register('make')}
        />
        <Input
          label="Model"
          hint="For example Corolla."
          error={errors.model?.message}
          data-testid="vehicle-model"
          {...register('model')}
        />
        <Input
          label="Variant (optional)"
          hint="For example Altis Grande 1.8."
          error={errors.variant?.message}
          data-testid="vehicle-variant"
          {...register('variant')}
        />
        <Input
          label="Year"
          type="number"
          inputMode="numeric"
          error={errors.year?.message}
          data-testid="vehicle-year"
          {...register('year', numberField)}
        />
        <Select
          label="Category"
          placeholder="Choose a category"
          options={CATEGORY_OPTIONS}
          error={errors.category?.message}
          data-testid="vehicle-category"
          {...register('category')}
        />
        <Select
          label="Transmission"
          placeholder="Choose a transmission"
          options={TRANSMISSION_OPTIONS}
          error={errors.transmission?.message}
          data-testid="vehicle-transmission"
          {...register('transmission')}
        />
        <Select
          label="Fuel"
          placeholder="Choose a fuel type"
          options={FUEL_OPTIONS}
          error={errors.fuel?.message}
          data-testid="vehicle-fuel"
          {...register('fuel')}
        />
        <div className="grid grid-cols-2 gap-5">
          <Input
            label="Seats"
            type="number"
            inputMode="numeric"
            error={errors.seats?.message}
            data-testid="vehicle-seats"
            {...register('seats', numberField)}
          />
          <Input
            label="Bags"
            type="number"
            inputMode="numeric"
            error={errors.bags?.message}
            data-testid="vehicle-bags"
            {...register('bags', numberField)}
          />
        </div>
        <Select
          label="City"
          placeholder="Choose a city"
          options={CITY_OPTIONS}
          error={errors.city?.message}
          data-testid="vehicle-city"
          {...register('city')}
        />
        <Input
          label="Pickup area"
          hint="Where customers collect the car."
          error={errors.pickupArea?.message}
          data-testid="vehicle-pickup-area"
          {...register('pickupArea')}
        />
      </div>
      <Textarea
        label="Description (optional)"
        hint="Condition, extras, anything a customer should know."
        maxLength={LIMITS.DESCRIPTION_MAX}
        error={errors.description?.message}
        data-testid="vehicle-description"
        {...register('description')}
      />
      <StepActions vehicleId={vehicle?.id} step={1} saving={saving} />
      <LeaveGuardDialog blocker={guard.blocker} />
    </form>
  );
}
