import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderWithApp } from '../../test/render.jsx';
import { AdminOverviewPage } from './AdminOverviewPage.jsx';
import { ListingsPage } from './ListingsPage.jsx';
import { UsersPage } from './UsersPage.jsx';

const json = (status, body) => new Response(JSON.stringify(body), { status });
const admin = { id: 'a1', role: 'admin', fullName: 'AutoLink Admin', email: 'admin@mail.test' };

/** Fake API: "METHOD path-prefix" → response factory; calls are recorded. */
function stubApi(routes) {
  const calls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const path = String(url).replace('/api', '');
      const method = init.method ?? 'GET';
      calls.push({ method, path, body: init.body ? JSON.parse(init.body) : undefined });
      const key = Object.keys(routes).find((k) => {
        const [m, prefix] = k.split(' ');
        return m === method && path.startsWith(prefix);
      });
      return key
        ? routes[key]({ path, init })
        : json(404, { error: 'Not found.', code: 'NOT_FOUND' });
    }),
  );
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

const pageOf = (items) => ({ items, page: 1, pageSize: 20, total: items.length });

const users = [
  {
    id: 'u1',
    fullName: 'Ayesha Malik',
    email: 'ayesha@mail.test',
    phone: '+923001234567',
    role: 'customer',
    status: 'active',
    createdAt: '2026-12-01T10:00:00.000Z',
    dealership: null,
  },
  {
    id: 'u2',
    fullName: 'Imran Qureshi',
    email: 'imran@mail.test',
    phone: null,
    role: 'dealer',
    status: 'suspended',
    createdAt: '2026-11-20T10:00:00.000Z',
    dealership: { id: 'd1', businessName: 'Prestige Rentals' },
  },
  {
    id: 'a1',
    fullName: 'AutoLink Admin',
    email: 'admin@mail.test',
    phone: null,
    role: 'admin',
    status: 'active',
    createdAt: '2026-11-01T10:00:00.000Z',
    dealership: null,
  },
];

const vehicles = [
  {
    id: 'v1',
    make: 'Honda',
    model: 'Civic',
    variant: 'RS Turbo',
    year: 2023,
    city: 'Lahore',
    status: 'active',
    pricePerDay: 12000,
    openBookings: 2,
    createdAt: '2026-12-02T10:00:00.000Z',
    dealership: { id: 'd1', businessName: 'Prestige Rentals' },
  },
  {
    id: 'v2',
    make: 'Suzuki',
    model: 'Swift',
    variant: null,
    year: 2021,
    city: 'Karachi',
    status: 'removed',
    pricePerDay: 6000,
    openBookings: 0,
    createdAt: '2026-11-02T10:00:00.000Z',
    dealership: { id: 'd2', businessName: 'Harbour Cars' },
  },
];

describe('UsersPage', () => {
  const renderUsers = (path = '/admin/users') =>
    renderWithApp([{ path: '/admin/users', element: <UsersPage /> }], { user: admin, path });

  it('lists accounts with role, dealership and status; admins get no action', async () => {
    stubApi({ 'GET /admin/users': () => json(200, pageOf(users)) });
    renderUsers();
    const table = await screen.findByTestId('admin-users-table');
    expect(within(table).getByText('ayesha@mail.test')).toBeTruthy();
    expect(screen.getByTestId('admin-user-status-u2').textContent).toBe('Suspended');
    expect(screen.getByTestId('admin-user-dealership-u2').getAttribute('href')).toBe('/dealers/d1');
    expect(screen.getByTestId('admin-user-suspend-u1')).toBeTruthy();
    expect(screen.getByTestId('admin-user-reactivate-u2')).toBeTruthy();
    expect(screen.queryByTestId('admin-user-suspend-a1')).toBeNull();
    expect(screen.queryByTestId('admin-user-reactivate-a1')).toBeNull();
    expect(document.title).toBe('Users · AutoLink');
  });

  it('sends the search on submit and the filters from the URL', async () => {
    const calls = stubApi({ 'GET /admin/users': () => json(200, pageOf(users)) });
    const { router } = renderUsers('/admin/users?role=dealer');
    await screen.findByTestId('admin-users-table');
    expect(calls.at(-1).path).toBe('/admin/users?role=dealer&page=1&pageSize=20');

    await userEvent.type(screen.getByTestId('admin-users-q'), '  malik ');
    await userEvent.click(screen.getByTestId('admin-users-search'));
    await waitFor(() => expect(router.state.location.search).toBe('?role=dealer&q=malik'));
    await waitFor(() =>
      expect(calls.at(-1).path).toBe('/admin/users?q=malik&role=dealer&page=1&pageSize=20'),
    );

    await userEvent.click(screen.getByTestId('admin-users-clear'));
    await waitFor(() => expect(router.state.location.search).toBe(''));
    expect(screen.getByTestId('admin-users-q').value).toBe('');
  });

  it('suspends after a confirm and reports it', async () => {
    let list = users;
    const calls = stubApi({
      'GET /admin/users': () => json(200, pageOf(list)),
      'PATCH /admin/users/u1/status': () => {
        list = users.map((u) => (u.id === 'u1' ? { ...u, status: 'suspended' } : u));
        return json(200, { ...users[0], status: 'suspended' });
      },
    });
    renderUsers();
    await userEvent.click(await screen.findByTestId('admin-user-suspend-u1'));
    const dialog = await screen.findByTestId('admin-user-suspend-dialog-u1');
    expect(dialog.textContent).toContain('signed out on every device');
    await userEvent.click(within(dialog).getByTestId('admin-user-suspend-confirm-u1'));

    expect(
      await screen.findByText('Ayesha Malik is suspended and signed out everywhere.'),
    ).toBeTruthy();
    expect(calls.find((c) => c.method === 'PATCH').body).toEqual({ status: 'suspended' });
    await waitFor(() =>
      expect(screen.getByTestId('admin-user-status-u1').textContent).toBe('Suspended'),
    );
  });

  it('reactivates straight away and shows API errors as written', async () => {
    const calls = stubApi({
      'GET /admin/users': () => json(200, pageOf(users)),
      'PATCH /admin/users/u2/status': () =>
        json(409, { error: 'Someone changed this account. Reload and try again.', code: 'X' }),
    });
    renderUsers();
    await userEvent.click(await screen.findByTestId('admin-user-reactivate-u2'));
    expect(
      await screen.findByText('Someone changed this account. Reload and try again.'),
    ).toBeTruthy();
    expect(calls.find((c) => c.method === 'PATCH').body).toEqual({ status: 'active' });
  });

  it('shows an empty state for a search with no matches, and an error with retry', async () => {
    let fail = true;
    stubApi({
      'GET /admin/users': () =>
        fail ? json(500, { error: 'Boom', code: 'INTERNAL' }) : json(200, pageOf([])),
    });
    renderUsers('/admin/users?q=nobody');
    const error = await screen.findByTestId('admin-users-error');
    fail = false;
    await userEvent.click(within(error).getByRole('button'));
    const empty = await screen.findByTestId('admin-users-empty');
    expect(empty.textContent).toContain('No users match');
  });
});

describe('ListingsPage', () => {
  const renderListings = (path = '/admin/listings') =>
    renderWithApp([{ path: '/admin/listings', element: <ListingsPage /> }], {
      user: admin,
      path,
    });

  it('lists every listing; only live cars link out and removed ones have no action', async () => {
    stubApi({ 'GET /admin/vehicles': () => json(200, pageOf(vehicles)) });
    renderListings();
    await screen.findByTestId('admin-listings-table');
    expect(screen.getByTestId('admin-listing-link-v1').getAttribute('href')).toBe('/cars/v1');
    expect(screen.queryByTestId('admin-listing-link-v2')).toBeNull();
    expect(screen.getByTestId('admin-listing-open-v1').textContent).toBe('2');
    expect(screen.getByTestId('admin-listing-status-v2').textContent).toBe('Removed');
    expect(screen.getByTestId('admin-listing-remove-v1')).toBeTruthy();
    expect(screen.queryByTestId('admin-listing-remove-v2')).toBeNull();
  });

  it('shows a dash for a draft listing that has no price yet', async () => {
    const draft = { ...vehicles[0], id: 'v3', status: 'draft', pricePerDay: null, openBookings: 0 };
    stubApi({ 'GET /admin/vehicles': () => json(200, pageOf([draft])) });
    renderListings();
    await screen.findByTestId('admin-listings-table');
    expect(screen.getByTestId('admin-listing-price-v3').textContent).toBe('-');
  });

  it('filters by status from the select', async () => {
    const calls = stubApi({ 'GET /admin/vehicles': () => json(200, pageOf(vehicles)) });
    const { router } = renderListings();
    await screen.findByTestId('admin-listings-table');
    await userEvent.selectOptions(screen.getByTestId('admin-listings-status'), 'removed');
    await waitFor(() => expect(router.state.location.search).toBe('?status=removed'));
    await waitFor(() =>
      expect(calls.at(-1).path).toBe('/admin/vehicles?status=removed&page=1&pageSize=20'),
    );
  });

  it('says what removal cancels, then removes and reports it', async () => {
    const calls = stubApi({
      'GET /admin/vehicles': () => json(200, pageOf(vehicles)),
      'PATCH /admin/vehicles/v1/remove': () =>
        json(200, { id: 'v1', status: 'removed', cancelledBookings: 2 }),
    });
    renderListings();
    await userEvent.click(await screen.findByTestId('admin-listing-remove-v1'));
    const dialog = await screen.findByTestId('admin-listing-remove-dialog-v1');
    expect(dialog.textContent).toContain('2023 Honda Civic RS Turbo from Prestige Rentals');
    expect(dialog.textContent).toContain(
      '2 pending or confirmed bookings will be cancelled, card payments refunded and the customers told.',
    );
    await userEvent.click(within(dialog).getByTestId('admin-listing-remove-confirm-v1'));
    expect(
      await screen.findByText('2023 Honda Civic RS Turbo is removed and 2 bookings cancelled.'),
    ).toBeTruthy();
    expect(calls.filter((c) => c.method === 'PATCH').map((c) => c.path)).toEqual([
      '/admin/vehicles/v1/remove',
    ]);
  });

  it('keeps the listing when the dialog is dismissed', async () => {
    const calls = stubApi({ 'GET /admin/vehicles': () => json(200, pageOf(vehicles)) });
    renderListings();
    await userEvent.click(await screen.findByTestId('admin-listing-remove-v1'));
    await userEvent.click(await screen.findByTestId('admin-listing-remove-cancel-v1'));
    await waitFor(() => expect(screen.queryByTestId('admin-listing-remove-dialog-v1')).toBeNull());
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false);
  });
});

describe('AdminOverviewPage', () => {
  it('shows account and listing counts that open the filtered lists', async () => {
    const totals = {
      '/admin/users?page=1&pageSize=1': 18,
      '/admin/users?page=1&pageSize=1&status=suspended': 1,
      '/admin/vehicles?page=1&pageSize=1&status=active': 34,
      '/admin/vehicles?page=1&pageSize=1&status=removed': 0,
    };
    stubApi({
      'GET /admin/': ({ path }) =>
        json(200, { items: [], page: 1, pageSize: 1, total: totals[path] }),
    });
    renderWithApp(<AdminOverviewPage />, { user: admin });
    await waitFor(() =>
      expect(screen.getByTestId('admin-count-users-value').textContent).toBe('18'),
    );
    expect(screen.getByTestId('admin-count-suspended-value').textContent).toBe('1');
    expect(screen.getByTestId('admin-count-live-value').textContent).toBe('34');
    expect(screen.getByTestId('admin-count-removed-value').textContent).toBe('0');
    expect(screen.getByTestId('admin-count-suspended').getAttribute('href')).toBe(
      '/admin/users?status=suspended',
    );
  });
});
