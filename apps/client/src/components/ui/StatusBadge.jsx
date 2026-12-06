import { BOOKING_STATUSES } from '@autolink/shared';

import { cn } from '../../lib/cn.js';

const { PENDING, CONFIRMED, ACTIVE, COMPLETED, DECLINED, CANCELLED, EXPIRED } = BOOKING_STATUSES;

/** Label and outline per booking status (DESIGN_SYSTEM 2.4). Never colour alone. */
const STATUS_STYLES = Object.freeze({
  [PENDING]: { label: 'Awaiting dealer', className: 'border-warning text-warning' },
  [CONFIRMED]: { label: 'Confirmed', className: 'border-success text-success' },
  [ACTIVE]: { label: 'On trip', className: 'border-accent-fg text-accent-fg' },
  [COMPLETED]: { label: 'Completed', className: 'border-hairline text-fg-muted' },
  [DECLINED]: { label: 'Declined', className: 'border-hairline text-fg-muted' },
  [CANCELLED]: { label: 'Cancelled', className: 'border-danger text-danger' },
  [EXPIRED]: { label: 'Expired', className: 'border-danger text-danger' },
});

/** @param {{ status: string, className?: string } & Record<string, any>} props */
export function StatusBadge({ status, className, ...props }) {
  const style = STATUS_STYLES[status] ?? {
    label: status,
    className: 'border-hairline text-fg-muted',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-sm border px-2 py-1 text-label font-semibold tracking-label uppercase',
        style.className,
        className,
      )}
      {...props}
    >
      {style.label}
    </span>
  );
}

export const statusLabel = (status) => STATUS_STYLES[status]?.label ?? status;
