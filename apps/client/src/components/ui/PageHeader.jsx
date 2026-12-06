import { cn } from '../../lib/cn.js';

/** The 40 × 3 px rosso bar before hero and section eyebrows (DESIGN_SYSTEM 2.3). */
export function EyebrowRule() {
  return <span aria-hidden="true" className="inline-block h-0.75 w-10 bg-rosso" />;
}

/**
 * Eyebrow, H1, optional description and actions.
 * @param {{ title: string, eyebrow?: string, rule?: boolean, description?: string,
 *   actions?: import('react').ReactNode, className?: string }} props
 *   rule: show the rosso eyebrow rule (only where DESIGN_SYSTEM 2.3 lists it)
 */
export function PageHeader({ title, eyebrow, rule = false, description, actions, className }) {
  return (
    <header
      className={cn('flex flex-col gap-4 md:flex-row md:items-end md:justify-between', className)}
    >
      <div className="flex flex-col gap-3">
        {eyebrow && (
          <p className="eyebrow flex items-center gap-3">
            {rule && <EyebrowRule />}
            {eyebrow}
          </p>
        )}
        <h1 className="heading text-h1-sm md:text-h1">{title}</h1>
        {description && <p className="max-w-prose text-fg-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </header>
  );
}
