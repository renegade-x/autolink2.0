import { LIMITS, reviewReplySchema } from '@autolink/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { Button, FormAlert, Textarea, useToast } from '../../components/ui/index.js';
import { applyServerErrors } from '../../lib/formErrors.js';
import { useReplyToReview } from './useReviews.js';

/** The posted reply with an edit button. */
function PostedReply({ review, onEdit }) {
  return (
    <div
      className="flex max-w-prose flex-col gap-2 border-l-2 border-hairline pl-4"
      data-testid={`review-${review.id}-reply`}
    >
      <p className="text-meta font-semibold">Your reply</p>
      <p className="text-sm text-fg-muted">{review.dealerReply}</p>
      <Button
        variant="ghost"
        className="self-start"
        onClick={onEdit}
        data-testid={`review-${review.id}-edit`}
      >
        Edit reply
      </Button>
    </div>
  );
}

/**
 * The dealer's reply to one review: a form until replied, then the reply with
 * "Edit reply" (one reply per review, editable; PRD 6).
 * @param {{ review: Record<string, any> }} props
 */
export function ReplyBox({ review }) {
  const toast = useToast();
  const reply = useReplyToReview();
  const [editing, setEditing] = useState(false);
  const [formError, setFormError] = useState(null);
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(reviewReplySchema),
    defaultValues: { reply: review.dealerReply ?? '' },
  });

  if (review.dealerReply && !editing) {
    return <PostedReply review={review} onEdit={() => setEditing(true)} />;
  }

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    reply.mutate(
      { reviewId: review.id, reply: values.reply },
      {
        onSuccess: ({ review: saved }) => {
          toast.success(
            review.dealerReply ? 'Reply updated.' : 'Reply posted. The customer has been told.',
          );
          reset({ reply: saved.dealerReply });
          setEditing(false);
        },
        onError: (error) => setFormError(applyServerErrors(error, setError, ['reply'])),
      },
    );
  });

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="flex max-w-prose flex-col gap-3"
      data-testid={`review-${review.id}-reply-form`}
    >
      <FormAlert message={formError} testId={`review-${review.id}-reply-error`} />
      <Textarea
        id={`reply-${review.id}`}
        label={review.dealerReply ? 'Edit your reply' : 'Reply publicly'}
        rows={3}
        maxLength={LIMITS.REPLY.max}
        hint={`Shown under the review on your car and dealership pages. Up to ${LIMITS.REPLY.max} characters.`}
        error={errors.reply?.message}
        data-testid={`review-${review.id}-reply-text`}
        {...register('reply')}
      />
      <div className="flex flex-wrap gap-3">
        <Button
          type="submit"
          loading={reply.isPending}
          data-testid={`review-${review.id}-reply-send`}
        >
          {review.dealerReply ? 'Save reply' : 'Post reply'}
        </Button>
        {editing && (
          <Button
            variant="ghost"
            onClick={() => {
              reset({ reply: review.dealerReply });
              setFormError(null);
              setEditing(false);
            }}
            data-testid={`review-${review.id}-reply-cancel`}
          >
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
