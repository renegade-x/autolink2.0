import { Link } from 'react-router';

import { cn } from '../../lib/cn.js';

const TONES = {
  success: 'text-success',
  danger: 'text-danger',
  muted: 'text-fg-muted',
};

/**
 * Label, big number (Archivo) and a comparison line (DESIGN_SYSTEM 7).
 * With `to`, the whole card is a link.
 * @param {{ label: string, value: import('react').ReactNode,
 *   comparison?: { text: string, tone?: 'success' | 'danger' | 'muted' },
 *   to?: string, testId: string, className?: string }} props
 */
export function StatCard({ label, value, comparison, to, testId, className }) {
  const body = (
    <>
      <span className="eyebrow">{label}</span>
      <span
        className="font-display text-2xl font-bold whitespace-nowrap tabular 2xl:text-3xl"
        data-testid={`${testId}-value`}
      >
        {value}
      </span>
      {comparison && (
        <span
          className={cn('text-sm', TONES[comparison.tone ?? 'muted'])}
          data-testid={`${testId}-comparison`}
        >
          {comparison.text}
        </span>
      )}
    </>
  );
  const classes = cn(
    'flex min-w-0 flex-col gap-2 rounded-md border border-hairline bg-surface-1 p-5',
    className,
  );
  return to ? (
    <Link
      to={to}
      className={cn(classes, 'transition-colors duration-fast hover:border-fg-subtle')}
      data-testid={testId}
    >
      {body}
    </Link>
  ) : (
    <div className={classes} data-testid={testId}>
      {body}
    </div>
  );
}
