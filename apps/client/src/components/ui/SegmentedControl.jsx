import { useId } from 'react';

import { cn } from '../../lib/cn.js';

/**
 * A small set of mutually exclusive buttons (e.g. Self-drive / With driver).
 * Buttons use aria-pressed inside a labelled group (DESIGN_SYSTEM 7).
 * @param {{ label: string, options: Array<{ value: string, label: string }>,
 *   value: string, onChange: (value: string) => void, name?: string,
 *   hideLabel?: boolean, className?: string } & Record<string, any>} props
 */
export function SegmentedControl({
  label,
  options,
  value,
  onChange,
  name,
  hideLabel,
  className,
  ...props
}) {
  const labelId = useId();
  return (
    <div className={cn('flex flex-col gap-2', className)} {...props}>
      <span id={labelId} className={cn('eyebrow', hideLabel && 'sr-only')}>
        {label}
      </span>
      <div
        role="group"
        aria-labelledby={labelId}
        className="inline-flex rounded-sm border border-hairline bg-surface-2 p-1"
      >
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              data-testid={name ? `${name}-${option.value}` : undefined}
              onClick={() => onChange(option.value)}
              className={cn(
                'min-h-touch flex-1 rounded-sm px-4 text-sm font-semibold whitespace-nowrap',
                'transition-colors duration-(--duration-fast)',
                selected ? 'bg-accent text-on-accent' : 'text-fg-muted hover:text-fg',
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
