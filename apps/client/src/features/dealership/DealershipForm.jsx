import { CITIES, dealershipSchema } from '@autolink/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { Button, FormAlert, Input, Select, Textarea } from '../../components/ui/index.js';
import { applyServerErrors } from '../../lib/formErrors.js';
import { useSaveDealership } from './useDealership.js';

const FIELDS = ['businessName', 'addressLine', 'area', 'city', 'phone', 'openingHours', 'about'];
const CITY_OPTIONS = CITIES.map((city) => ({ value: city, label: city }));

/** Text inputs start as '' rather than null. */
const toFormValues = (dealership) =>
  Object.fromEntries(FIELDS.map((key) => [key, dealership?.[key] ?? '']));

/**
 * The dealership profile (PRD 5.2), used by onboarding and the profile page.
 * @param {{ dealership: Record<string, any>, submitLabel: string,
 *   onSaved?: (dealership: Record<string, any>) => void }} props
 */
export function DealershipForm({ dealership, submitLabel, onSaved }) {
  const save = useSaveDealership();
  const [formError, setFormError] = useState(null);
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(dealershipSchema),
    defaultValues: toFormValues(dealership),
  });

  const onSubmit = (values) => {
    setFormError(null);
    save.mutate(values, {
      onSuccess: ({ dealership: saved }) => {
        reset(toFormValues(saved));
        onSaved?.(saved);
      },
      onError: (error) => setFormError(applyServerErrors(error, setError, FIELDS)),
    });
  };

  return (
    <form
      noValidate
      onSubmit={handleSubmit(onSubmit)}
      className="flex flex-col gap-5"
      data-testid="dealership-form"
    >
      <FormAlert message={formError} testId="dealership-error" />
      <Input
        label="Business name"
        autoComplete="organization"
        error={errors.businessName?.message}
        data-testid="dealership-business-name"
        {...register('businessName')}
      />
      <Input
        label="Address"
        autoComplete="street-address"
        hint="Street and building, as customers should find it."
        error={errors.addressLine?.message}
        data-testid="dealership-address"
        {...register('addressLine')}
      />
      <div className="grid gap-5 md:grid-cols-2">
        <Input
          label="Area"
          hint="For example Gulberg III or DHA Phase 5."
          error={errors.area?.message}
          data-testid="dealership-area"
          {...register('area')}
        />
        <Select
          label="City"
          placeholder="Choose a city"
          options={CITY_OPTIONS}
          error={errors.city?.message}
          data-testid="dealership-city"
          {...register('city')}
        />
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <Input
          label="Phone"
          type="tel"
          autoComplete="tel"
          hint="Customers call this number about their booking."
          error={errors.phone?.message}
          data-testid="dealership-phone"
          {...register('phone')}
        />
        <Input
          label="Opening hours"
          hint="For example Mon-Sat 9:00-20:00."
          error={errors.openingHours?.message}
          data-testid="dealership-opening-hours"
          {...register('openingHours')}
        />
      </div>
      <Textarea
        label="About (optional)"
        hint="A few lines customers see on your dealership page."
        error={errors.about?.message}
        data-testid="dealership-about"
        {...register('about')}
      />
      <Button
        type="submit"
        loading={save.isPending}
        className="self-start"
        data-testid="dealership-submit"
      >
        {submitLabel}
      </Button>
    </form>
  );
}
