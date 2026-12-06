import { LIMITS } from '@autolink/shared';
import { CircleAlert, Star } from 'lucide-react';

import { cn } from '../../lib/cn.js';

const SCORES = Array.from(
  { length: LIMITS.RATING.max - LIMITS.RATING.min + 1 },
  (_, i) => LIMITS.RATING.min + i,
);

/**
 * Star rating input: a radio group with one 44 px star per score, so arrows,
 * Tab and screen readers work as they do for any radio group (DESIGN_SYSTEM 7).
 * @param {{ label: string, name: string, value: number | undefined,
 *   onChange: (score: number) => void, onBlur?: () => void, error?: string,
 *   testId: string, ref?: import('react').Ref<HTMLInputElement>, className?: string }} props
 */
export function RatingInput({
  label,
  name,
  value,
  onChange,
  onBlur,
  error,
  testId,
  ref,
  className,
}) {
  const errorId = error ? `field-${name}-error` : undefined;
  return (
    <fieldset
      className={cn('flex flex-col gap-1', className)}
      aria-describedby={errorId}
      data-testid={testId}
    >
      <legend className="eyebrow mb-1">{label}</legend>
      <div className="flex flex-wrap items-center gap-1">
        {SCORES.map((score) => (
          <label
            key={score}
            className={cn(
              'inline-flex size-touch cursor-pointer items-center justify-center rounded-sm',
              'hover:bg-surface-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus',
            )}
          >
            <input
              ref={score === LIMITS.RATING.min ? ref : undefined}
              type="radio"
              id={`field-${name}-${score}`}
              name={name}
              value={score}
              checked={value === score}
              onChange={() => onChange(score)}
              onBlur={onBlur}
              aria-invalid={error ? true : undefined}
              className="sr-only"
              data-testid={`${testId}-${score}`}
            />
            <Star
              aria-hidden="true"
              className={cn(
                'size-6 transition-colors duration-(--duration-fast)',
                value && score <= value ? 'fill-current text-accent-fg' : 'text-fg-subtle',
              )}
            />
            <span className="sr-only">
              {score} out of {LIMITS.RATING.max}
            </span>
          </label>
        ))}
        <span aria-hidden="true" className="ml-2 text-sm text-fg-muted tabular">
          {value ? `${value} of ${LIMITS.RATING.max}` : 'Not rated'}
        </span>
      </div>
      {error && (
        <p id={errorId} className="flex items-start gap-1.5 text-meta text-danger">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </fieldset>
  );
}
