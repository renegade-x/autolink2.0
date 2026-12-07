import {
  formatDate,
  optionsFrom,
  ROLE_LABELS,
  ROLE_VALUES,
  ROLES,
  USER_STATUS_LABELS,
  USER_STATUSES,
} from '@autolink/shared';
import { Users } from 'lucide-react';
import { Link } from 'react-router';

import { DataTable, PageHeader, StatusBadge } from '../../components/ui/index.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { pageFromParam, useUrlParams } from '../../lib/useUrlParams.js';
import { AdminFilters, AdminListBody, AdminPager } from './AdminList.jsx';
import { useAdminUsers } from './useAdmin.js';
import { UserStatusAction } from './UserStatusAction.jsx';

const PAGE_SIZE = 20;
const PREFIX = 'admin-users';
const pick = (value, allowed) => (allowed.includes(value) ? value : '');

const COLUMNS = [
  {
    key: 'name',
    header: 'User',
    sortValue: (u) => u.fullName,
    cell: (u) => (
      <div className="flex flex-col">
        <span className="font-semibold">{u.fullName}</span>
        <span className="text-meta break-all text-fg-muted">{u.email}</span>
        {u.phone && <span className="text-meta text-fg-muted tabular">{u.phone}</span>}
      </div>
    ),
  },
  {
    key: 'role',
    header: 'Role',
    sortValue: (u) => u.role,
    cell: (u) => (
      <div className="flex flex-col">
        <span>{ROLE_LABELS[u.role]}</span>
        {u.role === ROLES.DEALER && u.dealership && (
          <Link
            to={`/dealers/${u.dealership.id}`}
            className="text-meta text-accent-fg underline-offset-4 hover:underline"
            data-testid={`admin-user-dealership-${u.id}`}
          >
            {u.dealership.businessName}
          </Link>
        )}
      </div>
    ),
  },
  {
    key: 'joined',
    header: 'Joined',
    sortValue: (u) => u.createdAt,
    cell: (u) => <span className="whitespace-nowrap">{formatDate(u.createdAt, 'long')}</span>,
  },
  {
    key: 'status',
    header: 'Status',
    sortValue: (u) => u.status,
    cell: (u) => (
      <StatusBadge status={u.status} kind="user" data-testid={`admin-user-status-${u.id}`} />
    ),
  },
  {
    key: 'actions',
    header: <span className="sr-only">Actions</span>,
    className: 'text-right',
    cell: (u) => <UserStatusAction user={u} />,
  },
];

/** Admin Users (PRD 3): every account, searchable, with suspend and reactivate. */
export function UsersPage() {
  useDocumentTitle('Users');
  const [params, update] = useUrlParams();
  const q = params.get('q') ?? '';
  const role = pick(params.get('role'), ROLE_VALUES);
  const status = pick(params.get('status'), USER_STATUSES);
  const page = pageFromParam(params.get('page'));
  const list = useAdminUsers({ q, role, status, page, pageSize: PAGE_SIZE });
  const filtered = Boolean(q || role || status);

  return (
    <div className="flex flex-col gap-8 px-5 py-8 md:px-8 md:py-10" data-testid="admin-users-page">
      <PageHeader eyebrow="Admin panel" title="Users" />
      <AdminFilters
        key={q}
        prefix={PREFIX}
        searchLabel="Search users"
        placeholder="Name or email"
        q={q}
        update={update}
        selects={[
          {
            name: 'role',
            label: 'Role',
            placeholder: 'All roles',
            options: optionsFrom(ROLE_LABELS),
            value: role,
          },
          {
            name: 'status',
            label: 'Status',
            placeholder: 'All statuses',
            options: optionsFrom(USER_STATUS_LABELS),
            value: status,
          },
        ]}
      />
      <AdminListBody
        list={list}
        prefix={PREFIX}
        label="Loading users"
        empty={{
          icon: Users,
          title: filtered ? 'No users match' : 'No users yet',
          description: filtered
            ? 'Try another name, email, role or status.'
            : 'Customer and dealer accounts appear here once people sign up.',
        }}
      >
        {(users) => (
          <DataTable
            columns={COLUMNS}
            rows={users}
            rowKey={(u) => u.id}
            caption="User accounts"
            testId="admin-users-table"
          />
        )}
      </AdminListBody>
      <AdminPager list={list} page={page} pageSize={PAGE_SIZE} prefix={PREFIX} update={update} />
    </div>
  );
}
