import { useId } from 'react';

import { cn } from '../../lib/cn.js';

/**
 * Native checkbox with its label; the whole row is a 44 px hit area.
 * @param {{ label: import('react').ReactNode, hint?: string } & Record<string, any>} props
 */
export function Checkbox({ label, hint, className, id, ref, ...props }) {
  const generated = useId();
  const controlId = id ?? (props.name ? `field-${props.name}` : generated);
  const hintId = hint ? `${controlId}-hint` : undefined;
  return (
    <div className={cn('flex flex-col', className)}>
      <label
        htmlFor={controlId}
        className="flex min-h-touch cursor-pointer items-center gap-3 text-sm"
      >
        <input
          ref={ref}
          id={controlId}
          type="checkbox"
          aria-describedby={hintId}
          className="size-5 shrink-0 cursor-pointer rounded-sm accent-accent"
          {...props}
        />
        <span>{label}</span>
      </label>
      {hint && (
        <p id={hintId} className="ml-8 text-meta text-fg-muted">
          {hint}
        </p>
      )}
    </div>
  );
}
