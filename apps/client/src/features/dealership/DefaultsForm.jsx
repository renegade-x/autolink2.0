import { dealershipDefaultsSchema, VEHICLE_TERM_KEYS } from '@autolink/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { Button, FormAlert, useToast } from '../../components/ui/index.js';
import { applyServerErrors } from '../../lib/formErrors.js';
import { RulesEditor, rulesToForm } from '../fleet/RulesEditor.jsx';
import { TermsFields } from '../fleet/TermsFields.jsx';
import { useSaveDefaults } from './useDealership.js';

/**
 * API defaults → form values. Empty numbers stay null (register() keeps untouched
 * defaults as they are, so '' would fail the number schema); booleans become the
 * select's strings.
 */
function toFormValues({ terms, rules }) {
  const formTerms = Object.fromEntries(
    VEHICLE_TERM_KEYS.map((key) => {
      const value = terms[key];
      if (key === 'driverOption') return [key, value ?? null];
      if (key === 'instantBook') return [key, value == null ? '' : String(value)];
      return [key, value ?? null];
    }),
  );
  return { terms: formTerms, rules: rulesToForm(rules) };
}

const FIELD_NAMES = [...VEHICLE_TERM_KEYS.map((key) => `terms.${key}`), 'rules'];

/**
 * Default terms and rules for new cars (PRD 5.11). Each new car starts with them;
 * the dealer can still change any car.
 * @param {{ defaults: { terms: Record<string, any>, rules: any[] } }} props
 */
export function DefaultsForm({ defaults }) {
  const save = useSaveDefaults();
  const toast = useToast();
  const [formError, setFormError] = useState(null);
  const form = useForm({
    resolver: zodResolver(dealershipDefaultsSchema),
    defaultValues: toFormValues(defaults),
  });
  const { handleSubmit, setError, reset, formState } = form;

  const onSubmit = (values) => {
    setFormError(null);
    save.mutate(values, {
      onSuccess: ({ defaults: saved }) => {
        reset(toFormValues(saved));
        toast.success('Defaults saved. New cars start with them.');
      },
      onError: (error) => setFormError(applyServerErrors(error, setError, FIELD_NAMES)),
    });
  };

  return (
    <form
      noValidate
      onSubmit={handleSubmit(onSubmit)}
      className="flex flex-col gap-8"
      data-testid="defaults-form"
    >
      <FormAlert message={formError} testId="defaults-error" />
      <TermsFields
        form={form}
        prefix="terms."
        errors={formState.errors.terms}
        mode="defaults"
        testIdPrefix="defaults"
      />
      <RulesEditor form={form} testIdPrefix="defaults" />
      <Button
        type="submit"
        loading={save.isPending}
        className="self-start"
        data-testid="defaults-submit"
      >
        Save defaults
      </Button>
    </form>
  );
}
