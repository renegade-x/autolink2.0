import {
  formatDate,
  formatPKR,
  VEHICLE_STATUS_VALUES,
  VEHICLE_STATUSES,
  vehicleTitle,
} from '@autolink/shared';
import { Car } from 'lucide-react';
import { Link } from 'react-router';

import { DataTable, PageHeader, StatusBadge, statusLabel } from '../../components/ui/index.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { pageFromParam, useUrlParams } from '../../lib/useUrlParams.js';
import { AdminFilters, AdminListBody, AdminPager } from './AdminList.jsx';
import { RemoveListingAction } from './RemoveListingAction.jsx';
import { useAdminVehicles } from './useAdmin.js';

const PAGE_SIZE = 20;
const PREFIX = 'admin-listings';
const STATUS_OPTIONS = VEHICLE_STATUS_VALUES.map((value) => ({
  value,
  label: statusLabel(value, 'vehicle'),
}));
const linkClass = 'underline-offset-4 hover:underline';

const COLUMNS = [
  {
    key: 'car',
    header: 'Car',
    sortValue: (v) => vehicleTitle(v),
    cell: (v) =>
      // Only live cars have a public page.
      v.status === VEHICLE_STATUSES.ACTIVE ? (
        <Link
          to={`/cars/${v.id}`}
          className={`font-semibold text-accent-fg ${linkClass}`}
          data-testid={`admin-listing-link-${v.id}`}
        >
          {vehicleTitle(v)}
        </Link>
      ) : (
        <span className="font-semibold">{vehicleTitle(v)}</span>
      ),
  },
  {
    key: 'dealership',
    header: 'Dealership',
    sortValue: (v) => v.dealership.businessName,
    cell: (v) => (
      <div className="flex flex-col">
        <Link
          to={`/dealers/${v.dealership.id}`}
          className={linkClass}
          data-testid={`admin-listing-dealer-${v.id}`}
        >
          {v.dealership.businessName}
        </Link>
        <span className="text-meta text-fg-muted">{v.city}</span>
      </div>
    ),
  },
  {
    key: 'price',
    header: 'Per day',
    className: 'text-right',
    sortValue: (v) => v.pricePerDay ?? 0,
    // Drafts have no price until the dealer finishes the car form.
    cell: (v) => (
      <span className="whitespace-nowrap tabular" data-testid={`admin-listing-price-${v.id}`}>
        {v.pricePerDay == null ? '-' : formatPKR(v.pricePerDay)}
      </span>
    ),
  },
  {
    key: 'open',
    header: 'Open bookings',
    className: 'text-right',
    sortValue: (v) => v.openBookings,
    cell: (v) => (
      <span className="tabular" data-testid={`admin-listing-open-${v.id}`}>
        {v.openBookings}
      </span>
    ),
  },
  {
    key: 'added',
    header: 'Added',
    sortValue: (v) => v.createdAt,
    cell: (v) => <span className="whitespace-nowrap">{formatDate(v.createdAt, 'long')}</span>,
  },
  {
    key: 'status',
    header: 'Status',
    sortValue: (v) => v.status,
    cell: (v) => (
      <StatusBadge status={v.status} kind="vehicle" data-testid={`admin-listing-status-${v.id}`} />
    ),
  },
  {
    key: 'actions',
    header: <span className="sr-only">Actions</span>,
    className: 'text-right',
    cell: (v) => <RemoveListingAction vehicle={v} />,
  },
];

/** Admin Listings (PRD 3): every car on AutoLink, searchable, with remove. */
export function ListingsPage() {
  useDocumentTitle('Listings');
  const [params, update] = useUrlParams();
  const q = params.get('q') ?? '';
  const status = VEHICLE_STATUS_VALUES.includes(params.get('status')) ? params.get('status') : '';
  const page = pageFromParam(params.get('page'));
  const list = useAdminVehicles({ q, status, page, pageSize: PAGE_SIZE });
  const filtered = Boolean(q || status);

  return (
    <div
      className="flex flex-col gap-8 px-5 py-8 md:px-8 md:py-10"
      data-testid="admin-listings-page"
    >
      <PageHeader eyebrow="Admin panel" title="Listings" />
      <AdminFilters
        key={q}
        prefix={PREFIX}
        searchLabel="Search listings"
        placeholder="Car or dealership"
        q={q}
        update={update}
        selects={[
          {
            name: 'status',
            label: 'Status',
            placeholder: 'All statuses',
            options: STATUS_OPTIONS,
            value: status,
          },
        ]}
      />
      <AdminListBody
        list={list}
        prefix={PREFIX}
        label="Loading listings"
        empty={{
          icon: Car,
          title: filtered ? 'No listings match' : 'No listings yet',
          description: filtered
            ? 'Try another car, dealership or status.'
            : 'Cars appear here as soon as a dealer starts a listing.',
        }}
      >
        {(vehicles) => (
          <DataTable
            columns={COLUMNS}
            rows={vehicles}
            rowKey={(v) => v.id}
            caption="Car listings"
            testId="admin-listings-table"
          />
        )}
      </AdminListBody>
      <AdminPager list={list} page={page} pageSize={PAGE_SIZE} prefix={PREFIX} update={update} />
    </div>
  );
}
