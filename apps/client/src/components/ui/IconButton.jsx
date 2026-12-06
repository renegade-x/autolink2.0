import { cn } from '../../lib/cn.js';

/**
 * 44 × 44 icon-only button. `label` becomes the accessible name (DESIGN_SYSTEM 6).
 * @param {{ label: string, children: import('react').ReactNode } & Record<string, any>} props
 */
export function IconButton({ label, className, children, type = 'button', ref, ...props }) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex size-touch items-center justify-center rounded-sm text-fg',
        'transition-colors duration-(--duration-fast) hover:bg-surface-2',
        'disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-5',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
