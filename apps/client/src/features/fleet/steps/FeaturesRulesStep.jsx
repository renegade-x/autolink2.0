import { FEATURE_GROUP_LABELS, vehicleFeaturesRulesSchema } from '@autolink/shared';

import { Checkbox, ErrorState, FormAlert, Skeleton } from '../../../components/ui/index.js';
import { LeaveGuardDialog } from '../../../lib/useLeaveGuard.jsx';
import { RulesEditor, rulesToForm } from '../RulesEditor.jsx';
import { useFeatures } from '../useFleet.js';
import { useStepForm } from '../useStepForm.js';
import { StepActions } from './StepActions.jsx';

const RULE_FIELDS = ['ruleKey', 'customText', 'fineAmount'];

/** Server errors can land on the features list and on any rule row. */
const fieldNamesFor = (values) => [
  'featureIds',
  'rules',
  ...values.rules.flatMap((_, index) => RULE_FIELDS.map((field) => `rules.${index}.${field}`)),
];

/** @param {{ id: string, group: string, name: string }[]} features */
function byGroup(features) {
  return Object.keys(FEATURE_GROUP_LABELS)
    .map((group) => ({ group, items: features.filter((f) => f.group === group) }))
    .filter(({ items }) => items.length > 0);
}

/** @param {{ form: import('react-hook-form').UseFormReturn<any> }} props */
function FeaturePicker({ form }) {
  const features = useFeatures();
  if (features.isPending) return <Skeleton className="h-40" />;
  if (features.isError) {
    return (
      <ErrorState
        title="Features did not load"
        description="Check your connection and try again."
        onRetry={() => features.refetch()}
        testId="vehicle-features-error"
      />
    );
  }
  const error = form.formState.errors.featureIds;
  return (
    <fieldset className="flex flex-col gap-5" data-testid="vehicle-features">
      <legend className="eyebrow mb-2">Features</legend>
      {error?.message && (
        <p role="alert" className="text-meta text-danger">
          {error.message}
        </p>
      )}
      <div className="grid gap-6 md:grid-cols-2">
        {byGroup(features.data).map(({ group, items }) => (
          <div key={group} className="flex flex-col">
            <h3 className="mb-1 text-sm font-bold">{FEATURE_GROUP_LABELS[group]}</h3>
            {items.map((feature) => (
              <Checkbox
                key={feature.id}
                id={`vehicle-feature-${feature.slug}`}
                label={feature.name}
                value={feature.id}
                data-testid={`vehicle-feature-${feature.slug}`}
                {...form.register('featureIds')}
              />
            ))}
          </div>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Step 3: features customers can filter by, and the rules of the car.
 * @param {{ vehicle: Record<string, any>,
 *   saveFeatures: (ids: string[]) => Promise<any>, saveRules: (rules: any[]) => Promise<any>,
 *   onSaved: (vehicle: Record<string, any>) => void }} props
 */
export function FeaturesRulesStep({ vehicle, saveFeatures, saveRules, onSaved }) {
  const { form, formError, submit, guard, saving } = useStepForm({
    schema: vehicleFeaturesRulesSchema,
    defaultValues: { featureIds: vehicle.featureIds ?? [], rules: rulesToForm(vehicle.rules) },
    fieldNames: fieldNamesFor,
    // Sequential: each PUT returns the whole car, and the last one is the freshest.
    save: async (values, dirty) => {
      let result = { vehicle };
      if (dirty.featureIds) result = await saveFeatures(values.featureIds);
      if (dirty.rules) result = await saveRules(values.rules);
      return result;
    },
    onSaved: ({ vehicle: saved }) => onSaved(saved),
  });

  return (
    <form
      noValidate
      onSubmit={submit}
      className="flex flex-col gap-8"
      data-testid="vehicle-features-rules"
    >
      <FormAlert message={formError} testId="vehicle-features-rules-error" />
      <FeaturePicker form={form} />
      <RulesEditor form={form} testIdPrefix="vehicle" />
      <StepActions vehicleId={vehicle.id} step={3} saving={saving} />
      <LeaveGuardDialog blocker={guard.blocker} />
    </form>
  );
}
