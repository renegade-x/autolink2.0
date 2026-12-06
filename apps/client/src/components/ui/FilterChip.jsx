import { ChevronDown } from 'lucide-react';

import { cn } from '../../lib/cn.js';

/**
 * A filter toggle, 44 px tall. `pressed` = filter active (accent fill).
 * Pass `expanded` when the chip opens a popover or sheet (Phase 8 adds those).
 * @param {{ pressed?: boolean, expanded?: boolean, count?: number,
 *   children: import('react').ReactNode } & Record<string, any>} props
 */
export function FilterChip({
  pressed = false,
  expanded,
  count,
  className,
  children,
  ref,
  ...props
}) {
  const opensPanel = expanded !== undefined;
  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={opensPanel ? undefined : pressed}
      aria-expanded={opensPanel ? expanded : undefined}
      className={cn(
        'inline-flex min-h-touch items-center gap-2 rounded-sm border px-4 text-sm font-semibold whitespace-nowrap',
        'transition-colors duration-(--duration-base) ease-(--ease-out-soft)',
        pressed
          ? 'border-accent bg-accent text-on-accent'
          : 'border-hairline bg-transparent text-fg hover:bg-surface-2',
        className,
      )}
      {...props}
    >
      {children}
      {count > 0 && <span className="tabular">({count})</span>}
      {opensPanel && <ChevronDown aria-hidden="true" className="size-4" />}
    </button>
  );
}
