import {
  BOOKING_STATUSES,
  USER_STATUS,
  USER_STATUS_LABELS,
  VEHICLE_STATUSES,
} from '@autolink/shared';

import { cn } from '../../lib/cn.js';

const { PENDING, CONFIRMED, ACTIVE, COMPLETED, DECLINED, CANCELLED, EXPIRED } = BOOKING_STATUSES;

const MUTED = 'border-hairline text-fg-muted';

/** Label and outline per status (DESIGN_SYSTEM 2.4). Never colour alone. */
const STATUS_STYLES = Object.freeze({
  booking: {
    [PENDING]: { label: 'Awaiting dealer', className: 'border-warning text-warning' },
    [CONFIRMED]: { label: 'Confirmed', className: 'border-success text-success' },
    [ACTIVE]: { label: 'On trip', className: 'border-accent-fg text-accent-fg' },
    [COMPLETED]: { label: 'Completed', className: MUTED },
    [DECLINED]: { label: 'Declined', className: MUTED },
    [CANCELLED]: { label: 'Cancelled', className: 'border-danger text-danger' },
    [EXPIRED]: { label: 'Expired', className: 'border-danger text-danger' },
  },
  // Listing statuses reuse the same colour meanings: live = success, paused = warning.
  vehicle: {
    [VEHICLE_STATUSES.DRAFT]: { label: 'Draft', className: MUTED },
    [VEHICLE_STATUSES.ACTIVE]: { label: 'Live', className: 'border-success text-success' },
    [VEHICLE_STATUSES.PAUSED]: { label: 'Paused', className: 'border-warning text-warning' },
    [VEHICLE_STATUSES.ARCHIVED]: { label: 'Archived', className: MUTED },
    [VEHICLE_STATUSES.REMOVED]: { label: 'Removed', className: 'border-danger text-danger' },
  },
  user: {
    [USER_STATUS.ACTIVE]: {
      label: USER_STATUS_LABELS.active,
      className: 'border-success text-success',
    },
    [USER_STATUS.SUSPENDED]: {
      label: USER_STATUS_LABELS.suspended,
      className: 'border-danger text-danger',
    },
  },
});

/**
 * @param {{ status: string, kind?: 'booking' | 'vehicle' | 'user', className?: string }
 *   & Record<string, any>} props
 */
export function StatusBadge({ status, kind = 'booking', className, ...props }) {
  const style = STATUS_STYLES[kind][status] ?? { label: status, className: MUTED };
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

/**
 * @param {string} status
 * @param {'booking' | 'vehicle' | 'user'} [kind]
 */
export const statusLabel = (status, kind = 'booking') =>
  STATUS_STYLES[kind][status]?.label ?? status;
