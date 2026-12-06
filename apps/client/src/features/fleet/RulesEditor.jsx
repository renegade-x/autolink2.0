import { LIMITS, optionsFrom, RULE_KEYS, RULE_LABELS } from '@autolink/shared';
import { Plus, Trash2 } from 'lucide-react';
import { useFieldArray, useWatch } from 'react-hook-form';

import { Button, IconButton, Input, Select } from '../../components/ui/index.js';
import { toNumberOrUndefined } from '../../lib/formValues.js';

const RULE_OPTIONS = optionsFrom(RULE_LABELS);
const toNumberOrNull = (value) => toNumberOrUndefined(value) ?? null;

/**
 * API rules → form rows: text inputs get '', an empty fine stays null.
 * @param {{ ruleKey: string, customText: string | null, fineAmount: number | null }[]} rules
 */
export const rulesToForm = (rules = []) =>
  rules.map((rule) => ({
    ruleKey: rule.ruleKey,
    customText: rule.customText ?? '',
    fineAmount: rule.fineAmount ?? null,
  }));

/** A blank rule row: the first standard rule not used yet, else a custom one. */
function nextRule(rules) {
  const used = new Set(rules.map((rule) => rule.ruleKey));
  const free = Object.values(RULE_KEYS).find((key) => key !== RULE_KEYS.CUSTOM && !used.has(key));
  return { ruleKey: free ?? RULE_KEYS.CUSTOM, customText: '', fineAmount: null };
}

/**
 * Rules of the car (PRD 5.12): standard rules once each, custom rules with text,
 * each with an optional fine. Works inside any form that has a `rules` array.
 * @param {{ form: import('react-hook-form').UseFormReturn<any>, testIdPrefix: string }} props
 */
export function RulesEditor({ form, testIdPrefix }) {
  const { control, register, formState } = form;
  const { fields, append, remove } = useFieldArray({ control, name: 'rules' });
  const rules = useWatch({ control, name: 'rules' }) ?? [];
  const errors = formState.errors.rules;
  const full = fields.length >= LIMITS.RULES_MAX;

  return (
    <fieldset className="flex flex-col gap-4" data-testid={`${testIdPrefix}-rules`}>
      <legend className="eyebrow mb-2">Rules of the car</legend>
      {fields.length === 0 && (
        <p className="text-sm text-fg-muted">No rules yet. Customers see these before booking.</p>
      )}
      {typeof errors?.message === 'string' && (
        <p role="alert" className="text-meta text-danger">
          {errors.message}
        </p>
      )}
      <ol className="flex flex-col gap-4">
        {fields.map((field, index) => {
          const rowErrors = errors?.[index];
          const custom = rules[index]?.ruleKey === RULE_KEYS.CUSTOM;
          return (
            <li
              key={field.id}
              className="grid gap-4 rounded-sm border border-hairline p-4 md:grid-cols-[1fr_10rem_auto] md:items-start"
              data-testid={`${testIdPrefix}-rule-${index}`}
            >
              <div className="flex flex-col gap-4">
                <Select
                  label={`Rule ${index + 1}`}
                  options={RULE_OPTIONS}
                  error={rowErrors?.ruleKey?.message}
                  data-testid={`${testIdPrefix}-rule-${index}-key`}
                  {...register(`rules.${index}.ruleKey`)}
                />
                {custom && (
                  <Input
                    label="Rule text"
                    hint={`${LIMITS.RULE_CUSTOM_TEXT.min}-${LIMITS.RULE_CUSTOM_TEXT.max} characters.`}
                    error={rowErrors?.customText?.message}
                    data-testid={`${testIdPrefix}-rule-${index}-text`}
                    {...register(`rules.${index}.customText`)}
                  />
                )}
              </div>
              <Input
                label="Fine (Rs, optional)"
                type="number"
                inputMode="numeric"
                error={rowErrors?.fineAmount?.message}
                data-testid={`${testIdPrefix}-rule-${index}-fine`}
                {...register(`rules.${index}.fineAmount`, { setValueAs: toNumberOrNull })}
              />
              <IconButton
                label={`Remove rule ${index + 1}`}
                className="md:mt-6"
                onClick={() => remove(index)}
                data-testid={`${testIdPrefix}-rule-${index}-remove`}
              >
                <Trash2 aria-hidden="true" className="size-4" />
              </IconButton>
            </li>
          );
        })}
      </ol>
      <Button
        variant="secondary"
        size="sm"
        className="self-start"
        disabled={full}
        onClick={() => append(nextRule(rules))}
        data-testid={`${testIdPrefix}-rule-add`}
      >
        <Plus aria-hidden="true" className="size-4" />
        Add a rule
      </Button>
      {full && (
        <p className="text-meta text-fg-muted">A car can have up to {LIMITS.RULES_MAX} rules.</p>
      )}
    </fieldset>
  );
}
