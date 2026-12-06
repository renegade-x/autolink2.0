import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { applyServerErrors } from '../../lib/formErrors.js';
import { useLeaveGuard } from '../../lib/useLeaveGuard.jsx';

/**
 * One step of the car form: shared-schema validation, save on submit, server
 * errors on fields, and a warning before leaving with unsaved changes.
 * @param {{ schema: import('zod').ZodType, defaultValues: Record<string, any>,
 *   fieldNames: string[] | ((values: any) => string[]),
 *   save: (values: any, dirtyFields: Record<string, any>) => Promise<any>,
 *   onSaved: (result: any) => void }} options
 */
export function useStepForm({ schema, defaultValues, fieldNames, save, onSaved }) {
  const form = useForm({ resolver: zodResolver(schema), defaultValues });
  const [formError, setFormError] = useState(null);
  const guard = useLeaveGuard(form.formState.isDirty);

  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await save(values, form.formState.dirtyFields);
      guard.allowNavigation();
      onSaved(result);
    } catch (error) {
      const names = typeof fieldNames === 'function' ? fieldNames(values) : fieldNames;
      setFormError(applyServerErrors(error, form.setError, names));
    }
  });

  return { form, formError, submit, guard, saving: form.formState.isSubmitting };
}
