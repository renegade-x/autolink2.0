import { cn } from '../../lib/cn.js';

/**
 * Title, one line and one action (DESIGN_SYSTEM 7).
 * @param {{ title: string, description?: string, action?: import('react').ReactNode,
 *   icon?: import('react').ComponentType<any>, className?: string } & Record<string, any>} props
 */
export function EmptyState({ title, description, action, icon: Icon, className, ...props }) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-4 rounded-md border border-hairline bg-surface-1 px-6 py-12 text-center',
        className,
      )}
      {...props}
    >
      {Icon && <Icon aria-hidden="true" className="size-8 text-fg-subtle" />}
      <h2 className="heading text-base">{title}</h2>
      {description && <p className="max-w-prose text-sm text-fg-muted">{description}</p>}
      {action}
    </div>
  );
}
