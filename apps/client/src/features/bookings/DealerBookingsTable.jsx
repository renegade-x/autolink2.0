import { formatDate, formatPKR, vehicleTitle } from '@autolink/shared';
import { Link } from 'react-router';

import { DataTable, StatusBadge } from '../../components/ui/index.js';

const COLUMNS = [
  {
    key: 'reference',
    header: 'Booking',
    sortValue: (b) => b.reference,
    cell: (b) => (
      <Link
        to={`/dealer/bookings/${b.id}`}
        className="inline-flex min-h-touch items-center font-semibold whitespace-nowrap tabular text-accent-fg underline-offset-4 hover:underline"
        data-testid={`dealer-booking-link-${b.id}`}
      >
        {b.reference}
      </Link>
    ),
  },
  {
    key: 'car',
    header: 'Car',
    sortValue: (b) => vehicleTitle(b.vehicle),
    cell: (b) => <span className="font-semibold">{vehicleTitle(b.vehicle)}</span>,
  },
  {
    key: 'customer',
    header: 'Customer',
    sortValue: (b) => b.customer.fullName,
    cell: (b) => (
      <div className="flex flex-col">
        <span>{b.customer.fullName}</span>
        {b.customer.phone && (
          <span className="text-meta text-fg-muted tabular">{b.customer.phone}</span>
        )}
      </div>
    ),
  },
  {
    key: 'dates',
    header: 'Dates',
    sortValue: (b) => b.startDate,
    cell: (b) => (
      <span className="whitespace-nowrap">
        {formatDate(b.startDate)} to {formatDate(b.endDate)}
      </span>
    ),
  },
  {
    key: 'total',
    header: 'Total',
    className: 'text-right',
    sortValue: (b) => b.total,
    cell: (b) => <span className="whitespace-nowrap tabular">{formatPKR(b.total)}</span>,
  },
  {
    key: 'status',
    header: 'Status',
    sortValue: (b) => b.status,
    cell: (b) => <StatusBadge status={b.status} data-testid={`dealer-booking-status-${b.id}`} />,
  },
];

/** @param {{ bookings: Array<Record<string, any>> }} props */
export function DealerBookingsTable({ bookings }) {
  return (
    <DataTable
      columns={COLUMNS}
      rows={bookings}
      rowKey={(b) => b.id}
      caption="Bookings for your cars"
      testId="dealer-bookings-table"
    />
  );
}
