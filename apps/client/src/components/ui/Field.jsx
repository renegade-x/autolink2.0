import { CircleAlert } from 'lucide-react';
import { useId } from 'react';

import { cn } from '../../lib/cn.js';

export const CONTROL_CLASSES =
  'w-full rounded-sm border border-hairline bg-surface-2 px-4 text-fg placeholder:text-fg-subtle ' +
  'transition-colors duration-(--duration-fast) hover:border-fg-subtle ' +
  'focus-visible:border-focus disabled:cursor-not-allowed disabled:opacity-50 ' +
  'aria-invalid:border-danger';

/**
 * Ids and ARIA wiring shared by Input, Textarea and Select: the label points at
 * the control, and hint/error are linked with aria-describedby.
 * @param {{ id?: string, name?: string, hint?: string, error?: string }} props
 */
export function useFieldIds({ id, name, hint, error }) {
  const generated = useId();
  const controlId = id ?? (name ? `field-${name}` : generated);
  // The hint is hidden while an error shows (Field renders one or the other).
  const hintId = hint && !error ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  return {
    controlId,
    hintId,
    errorId,
    describedBy: [errorId, hintId].filter(Boolean).join(' ') || undefined,
  };
}

/**
 * Label above, control, then error (danger, with icon) or hint (muted).
 * @param {{ label: string, controlId: string, hint?: string, hintId?: string,
 *   error?: string, errorId?: string, required?: boolean, className?: string,
 *   children: import('react').ReactNode }} props
 */
export function Field({
  label,
  controlId,
  hint,
  hintId,
  error,
  errorId,
  required,
  className,
  children,
}) {
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <label htmlFor={controlId} className="eyebrow">
        {label}
        {required && (
          <span aria-hidden="true" className="text-fg-muted">
            {' '}
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p id={errorId} className="flex items-start gap-1.5 text-meta text-danger">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </p>
      ) : (
        hint && (
          <p id={hintId} className="text-meta text-fg-muted">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
