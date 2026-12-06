import { cn } from '../../lib/cn.js';

/**
 * Placeholder block shaped like the content it replaces; size it with className.
 * Hidden from assistive tech: the surrounding region announces loading instead.
 */
export function Skeleton({ className, ...props }) {
  return (
    <div
      aria-hidden="true"
      className={cn('rounded-md bg-surface-2 animate-pulse-soft', className)}
      {...props}
    />
  );
}

/** A labelled loading region for whole pages or sections. */
export function LoadingRegion({ label = 'Loading', className, children }) {
  return (
    <div role="status" aria-label={label} aria-busy="true" className={className}>
      {children}
    </div>
  );
}
