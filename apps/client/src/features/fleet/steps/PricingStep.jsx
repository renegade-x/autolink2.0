import { vehiclePricingSchema } from '@autolink/shared';

import { FormAlert, Input } from '../../../components/ui/index.js';
import { changedValues, numberField } from '../../../lib/formValues.js';
import { LeaveGuardDialog } from '../../../lib/useLeaveGuard.jsx';
import { TermsFields } from '../TermsFields.jsx';
import { useStepForm } from '../useStepForm.js';
import { PRICING_FIELDS, pricingToForm } from '../vehicleForm.js';
import { StepActions } from './StepActions.jsx';

/**
 * Step 2: the daily price and the terms. New drafts arrive prefilled with the
 * dealership's default terms.
 * @param {{ vehicle: Record<string, any>, update: (patch: any) => Promise<any>,
 *   onSaved: (vehicle: Record<string, any>) => void }} props
 */
export function PricingStep({ vehicle, update, onSaved }) {
  const { form, formError, submit, guard, saving } = useStepForm({
    schema: vehiclePricingSchema,
    defaultValues: pricingToForm(vehicle),
    fieldNames: PRICING_FIELDS,
    save: async (values, dirty) => {
      const patch = changedValues(values, dirty);
      return Object.keys(patch).length > 0 ? update(patch) : { vehicle };
    },
    onSaved: ({ vehicle: saved }) => onSaved(saved),
  });
  const { errors } = form.formState;

  return (
    <form
      noValidate
      onSubmit={submit}
      className="flex flex-col gap-5"
      data-testid="vehicle-pricing"
    >
      <FormAlert message={formError} testId="vehicle-pricing-error" />
      <Input
        label="Price per day (Rs)"
        type="number"
        inputMode="numeric"
        className="md:max-w-xs"
        error={errors.pricePerDay?.message}
        data-testid="vehicle-price"
        {...form.register('pricePerDay', numberField)}
      />
      <TermsFields form={form} errors={errors} testIdPrefix="vehicle" />
      <StepActions vehicleId={vehicle.id} step={2} saving={saving} />
      <LeaveGuardDialog blocker={guard.blocker} />
    </form>
  );
}
