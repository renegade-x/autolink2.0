import { LIMITS, REVIEW_ASPECTS, reviewCreateSchema } from '@autolink/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';

import { Button, FormAlert, RatingInput, Textarea, useToast } from '../../components/ui/index.js';
import { applyServerErrors } from '../../lib/formErrors.js';
import { useCreateReview } from './useReviews.js';

const SCORE_FIELDS = [{ key: 'rating', label: 'Overall' }, ...REVIEW_ASPECTS];
const FIELDS = [...SCORE_FIELDS.map((field) => field.key), 'comment'];

/**
 * Rate a completed trip: overall plus four aspects and an optional comment
 * (PRD 5.12). Validated with the shared schema; server errors land on fields.
 * @param {{ bookingId: string }} props
 */
export function ReviewForm({ bookingId }) {
  const toast = useToast();
  const create = useCreateReview(bookingId);
  const [formError, setFormError] = useState(null);
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({ resolver: zodResolver(reviewCreateSchema), defaultValues: { comment: '' } });

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    create.mutate(values, {
      onSuccess: () => toast.success('Thanks! Your review is published.'),
      onError: (error) => setFormError(applyServerErrors(error, setError, FIELDS)),
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5" data-testid="review-form">
      <FormAlert message={formError} testId="review-form-error" />
      <div className="grid gap-4 sm:grid-cols-2">
        {SCORE_FIELDS.map(({ key, label }) => (
          <Controller
            key={key}
            name={key}
            control={control}
            render={({ field }) => (
              <RatingInput
                ref={field.ref}
                label={label}
                name={key}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                error={errors[key]?.message}
                testId={`review-${key}`}
                className={key === 'rating' ? 'sm:col-span-2' : undefined}
              />
            )}
          />
        ))}
      </div>
      <Textarea
        id="review-comment"
        label="Comment (optional)"
        hint={`What went well, what could be better. Up to ${LIMITS.REVIEW_COMMENT_MAX} characters.`}
        maxLength={LIMITS.REVIEW_COMMENT_MAX}
        error={errors.comment?.message}
        data-testid="review-comment"
        {...register('comment')}
      />
      <Button
        type="submit"
        loading={create.isPending}
        className="self-start"
        data-testid="review-submit"
      >
        Publish review
      </Button>
    </form>
  );
}
