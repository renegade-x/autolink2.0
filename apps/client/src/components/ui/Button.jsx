import { LoaderCircle } from 'lucide-react';
import { Link } from 'react-router';

import { cn } from '../../lib/cn.js';

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-sm border font-bold whitespace-nowrap ' +
  'transition-colors duration-(--duration-fast) ease-(--ease-out-soft) ' +
  'disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50';

const VARIANTS = {
  primary: 'heading border-accent bg-accent text-on-accent hover:opacity-90',
  secondary: 'border-hairline bg-transparent text-fg hover:bg-surface-2',
  ghost: 'border-transparent bg-transparent text-fg hover:bg-surface-2',
  danger: 'border-danger bg-transparent text-danger hover:bg-surface-2',
};

const SIZES = {
  md: 'h-control px-6 text-sm',
  sm: 'h-control-sm min-w-touch px-4 text-meta',
};

/**
 * Button (DESIGN_SYSTEM 7). Renders a router <Link> when given `to`, and a plain
 * <a> when given `href` (files the browser downloads, such as CSV).
 * `loading` shows a spinner, disables the button and announces busy state.
 * @param {{ variant?: keyof VARIANTS, size?: keyof SIZES, loading?: boolean,
 *   fullWidth?: boolean, to?: string, href?: string, type?: 'button' | 'submit' | 'reset' } & Record<string, any>} props
 */
export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  to,
  href,
  type = 'button',
  disabled,
  className,
  children,
  ref,
  ...props
}) {
  const classes = cn(BASE, VARIANTS[variant], SIZES[size], fullWidth && 'w-full', className);
  const content = (
    <>
      {loading && <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />}
      {children}
    </>
  );

  if (href) {
    return (
      <a ref={ref} href={href} className={classes} {...props}>
        {content}
      </a>
    );
  }
  if (to) {
    return (
      <Link ref={ref} to={to} className={classes} aria-disabled={disabled || undefined} {...props}>
        {content}
      </Link>
    );
  }
  return (
    <button
      ref={ref}
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {content}
    </button>
  );
}
