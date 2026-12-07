import { Link } from 'react-router';

import { cn } from '../../lib/cn.js';

/**
 * Rosso stripe (skewed -18°) + AUTO + LINK in accent text (DESIGN_SYSTEM 2.3, 7).
 * Links home by default; pass `to={null}` for a plain mark.
 * @param {{ to?: string | null, className?: string } & Record<string, any>} props
 */
export function Logo({ to = '/', className, ...props }) {
  const mark = (
    <span className="heading inline-flex items-center gap-2 text-lg leading-none">
      <span aria-hidden="true" className="inline-block h-[1cap] w-1.5 -skew-x-[18deg] bg-rosso" />
      <span>
        Auto<span className="text-accent-fg">link</span>
      </span>
    </span>
  );
  if (to === null) {
    return (
      <span className={className} {...props}>
        {mark}
      </span>
    );
  }
  return (
    <Link
      to={to}
      aria-label="AutoLink home"
      data-testid="logo-home"
      className={cn('inline-flex min-h-touch items-center', className)}
      {...props}
    >
      {mark}
    </Link>
  );
}
