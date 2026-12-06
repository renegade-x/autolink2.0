import { formatPKR, vehicleTitle } from '@autolink/shared';
import { Car, Star } from 'lucide-react';

import { DataTable, StatusBadge } from '../../components/ui/index.js';
import { FleetRowActions } from './FleetRowActions.jsx';

/** Cover photo (400 px), or a placeholder while the car has none. */
function Cover({ vehicle }) {
  return vehicle.coverUrl ? (
    <img
      src={vehicle.coverUrl}
      alt=""
      loading="lazy"
      className="aspect-4/3 w-20 shrink-0 rounded-sm bg-surface-2 object-cover"
    />
  ) : (
    <span
      aria-hidden="true"
      className="flex aspect-4/3 w-20 shrink-0 items-center justify-center rounded-sm bg-surface-2 text-fg-subtle"
    >
      <Car className="size-6" />
    </span>
  );
}

const COLUMNS = [
  {
    key: 'car',
    header: 'Car',
    sortValue: (v) => vehicleTitle(v),
    cell: (v) => (
      <div className="flex items-center gap-3">
        <Cover vehicle={v} />
        <div className="flex max-w-48 min-w-0 flex-col" title={vehicleTitle(v)}>
          <span className="truncate font-semibold">{vehicleTitle(v)}</span>
          <span className="truncate text-meta text-fg-muted">
            {[v.pickupArea, v.city].filter(Boolean).join(', ') || 'No pickup place yet'}
          </span>
          <span className="text-meta text-fg-muted" data-testid={`fleet-photos-${v.id}`}>
            {v.photoCount === 1 ? '1 photo' : `${v.photoCount} photos`}
          </span>
        </div>
      </div>
    ),
  },
  {
    key: 'status',
    header: 'Status',
    sortValue: (v) => v.status,
    cell: (v) => (
      <StatusBadge kind="vehicle" status={v.status} data-testid={`fleet-status-${v.id}`} />
    ),
  },
  {
    key: 'price',
    header: 'Price per day',
    className: 'text-right',
    sortValue: (v) => v.pricePerDay,
    cell: (v) => <span className="tabular">{v.pricePerDay ? formatPKR(v.pricePerDay) : '-'}</span>,
  },
  {
    key: 'rating',
    header: 'Rating',
    sortValue: (v) => v.avgRating,
    cell: (v) =>
      v.avgRating === null ? (
        <span className="text-fg-muted">No reviews</span>
      ) : (
        <span className="inline-flex items-center gap-1 tabular">
          <Star aria-hidden="true" className="size-3.5 text-accent-fg" />
          {v.avgRating.toFixed(1)}
          <span className="text-fg-muted">({v.reviewCount})</span>
        </span>
      ),
  },
  {
    key: 'utilisation',
    header: 'Utilisation',
    className: 'text-right',
    sortValue: (v) => v.utilisationPct,
    cell: (v) =>
      v.utilisationPct === null ? (
        <span className="text-fg-muted">–</span>
      ) : (
        <span className="tabular">{v.utilisationPct}%</span>
      ),
  },
  {
    key: 'trips',
    header: 'Trips',
    className: 'text-right',
    sortValue: (v) => v.tripCount,
    cell: (v) => <span className="tabular">{v.tripCount}</span>,
  },
  {
    key: 'actions',
    header: <span className="sr-only">Actions</span>,
    className: 'text-right',
    cell: (v) => <FleetRowActions vehicle={v} />,
  },
];

/**
 * The dealer's cars, one page (PRD 5.11 Fleet).
 * @param {{ vehicles: Record<string, any>[] }} props
 */
export function FleetTable({ vehicles }) {
  return (
    <DataTable
      columns={COLUMNS}
      rows={vehicles}
      rowKey={(v) => v.id}
      caption="Your cars"
      testId="fleet-table"
    />
  );
}
