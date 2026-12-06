import { useId } from 'react';

import { cn } from '../../lib/cn.js';

/**
 * On/off switch: a native checkbox with role="switch", so it is announced as a
 * switch and still works with forms and keyboards.
 * @param {{ label: import('react').ReactNode } & Record<string, any>} props
 */
export function Switch({ label, className, id, ref, ...props }) {
  const generated = useId();
  const controlId = id ?? (props.name ? `field-${props.name}` : generated);
  return (
    <label
      htmlFor={controlId}
      className={cn('inline-flex min-h-touch cursor-pointer items-center gap-3 text-sm', className)}
    >
      <span className="relative inline-flex">
        <input
          ref={ref}
          id={controlId}
          type="checkbox"
          role="switch"
          className="peer absolute inset-0 size-full cursor-pointer opacity-0"
          {...props}
        />
        <span
          aria-hidden="true"
          className={cn(
            'h-6 w-11 rounded-sm border border-hairline bg-surface-3',
            'transition-colors duration-(--duration-fast)',
            'peer-checked:border-accent peer-checked:bg-accent',
            'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus',
            'peer-disabled:opacity-50',
          )}
        />
        <span
          aria-hidden="true"
          className={cn(
            'absolute top-1 left-1 size-4 rounded-sm bg-fg-muted',
            'transition-transform duration-(--duration-fast) ease-(--ease-out-soft)',
            'peer-checked:translate-x-5 peer-checked:bg-on-accent',
          )}
        />
      </span>
      <span>{label}</span>
    </label>
  );
}
