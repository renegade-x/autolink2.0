import { NOTIFICATION_POLL_MS } from '@autolink/shared';
import { focusManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Header } from '../../components/layout/Header.jsx';
import { renderWithApp } from '../../test/render.jsx';
import { NotificationBell } from './NotificationBell.jsx';
import { NotificationsPage } from './NotificationsPage.jsx';

const json = (status, body) => new Response(JSON.stringify(body), { status });

const note = (n, { read = false } = {}) => ({
  id: `n${n}`,
  type: 'booking.confirmed',
  title: `Booking confirmed ${n}`,
  body: `Prestige Rentals accepted your request ${n}.`,
  link: `/bookings/b${n}`,
  readAt: read ? '2026-12-06T10:00:00.000Z' : null,
  createdAt: '2026-12-06T09:00:00.000Z',
});

/**
 * A fake notifications API. `counts` answer the unread count in order (the last one
 * repeats); every request is recorded as "METHOD path".
 */
function stubApi({ counts = [2], items = [note(1), note(2, { read: true })], total } = {}) {
  const calls = [];
  let countCalls = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const path = String(url).replace('/api', '');
      calls.push(`${init.method ?? 'GET'} ${path}`);
      if (path === '/notifications/unread-count') {
        const count = counts[Math.min(countCalls, counts.length - 1)];
        countCalls += 1;
        return json(200, { count });
      }
      if (path.startsWith('/notifications?')) {
        const params = new URLSearchParams(path.split('?')[1]);
        return json(200, {
          items,
          page: Number(params.get('page')),
          pageSize: Number(params.get('pageSize')),
          total: total ?? items.length,
          unread: items.filter((n) => n.readAt === null).length,
        });
      }
      if (path === '/notifications/read-all') return json(200, { updated: 1 });
      if (path.endsWith('/read')) return json(200, { notification: { ...note(1), readAt: 'x' } });
      return json(404, { error: 'Not found.', code: 'NOT_FOUND' });
    }),
  );
  return calls;
}

const countCalls = (calls) => calls.filter((c) => c === 'GET /notifications/unread-count').length;

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  focusManager.setFocused(undefined);
});

describe('NotificationBell', () => {
  it('shows the unread count, capped at 9+', async () => {
    stubApi({ counts: [12] });
    renderWithApp(<NotificationBell role="customer" />);
    const bell = await screen.findByRole('button', { name: 'Notifications, 12 unread' });
    expect(within(bell).getByTestId('header-notifications-badge').textContent).toBe('9+');
  });

  it('has no badge when everything is read', async () => {
    const calls = stubApi({ counts: [0] });
    renderWithApp(<NotificationBell role="customer" />);
    await waitFor(() => expect(countCalls(calls)).toBe(1));
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeTruthy();
    expect(screen.queryByTestId('header-notifications-badge')).toBeNull();
  });

  it('loads the latest five only when opened; opening one marks it read', async () => {
    const calls = stubApi();
    const { router } = renderWithApp(<NotificationBell role="customer" />);
    await screen.findByRole('button', { name: 'Notifications, 2 unread' });
    expect(calls.some((c) => c.startsWith('GET /notifications?'))).toBe(false);

    await userEvent.click(screen.getByTestId('header-notifications'));
    const list = await screen.findByTestId('notifications-latest');
    expect(calls).toContain('GET /notifications?page=1&pageSize=5');
    expect(within(list).getByTestId('notification-n1').dataset.unread).toBe('true');
    expect(within(list).getByText('Unread:')).toBeTruthy();
    expect(screen.getByTestId('notifications-see-all').getAttribute('href')).toBe('/notifications');

    await userEvent.click(within(list).getByTestId('notification-n1'));
    await waitFor(() => expect(calls).toContain('POST /notifications/n1/read'));
    expect(router.state.location.pathname).toBe('/bookings/b1');
    expect(screen.queryByTestId('notifications-panel')).toBeNull();
  });

  it('does not mark an already read notification again', async () => {
    const calls = stubApi();
    renderWithApp(<NotificationBell role="dealer" />);
    await userEvent.click(await screen.findByTestId('header-notifications'));
    expect(screen.getByTestId('notifications-see-all').getAttribute('href')).toBe(
      '/dealer/notifications',
    );
    await userEvent.click(await screen.findByTestId('notification-n2'));
    expect(calls.filter((c) => c.startsWith('POST'))).toEqual([]);
  });

  it('marks all read and refreshes the count', async () => {
    const calls = stubApi({ counts: [2, 0] });
    renderWithApp(<NotificationBell role="customer" />);
    await userEvent.click(await screen.findByTestId('header-notifications'));
    await userEvent.click(await screen.findByTestId('notifications-read-all'));
    await waitFor(() =>
      expect(screen.getByTestId('header-notifications').getAttribute('aria-label')).toBe(
        'Notifications',
      ),
    );
    expect(calls).toContain('POST /notifications/read-all');
  });

  it('shows an empty message when there is nothing yet', async () => {
    stubApi({ counts: [0], items: [] });
    renderWithApp(<NotificationBell role="customer" />);
    await userEvent.click(await screen.findByTestId('header-notifications'));
    expect(await screen.findByTestId('notifications-latest-empty')).toBeTruthy();
  });

  describe('polling', () => {
    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
    });

    it('asks again every 30 seconds and shows the new count', async () => {
      const calls = stubApi({ counts: [1, 3] });
      renderWithApp(<NotificationBell role="customer" />);
      await screen.findByRole('button', { name: 'Notifications, 1 unread' });
      await act(() => vi.advanceTimersByTimeAsync(NOTIFICATION_POLL_MS));
      await screen.findByRole('button', { name: 'Notifications, 3 unread' });
      expect(countCalls(calls)).toBe(2);
    });

    it('pauses while the tab is hidden', async () => {
      const calls = stubApi({ counts: [1] });
      renderWithApp(<NotificationBell role="customer" />);
      await screen.findByRole('button', { name: 'Notifications, 1 unread' });
      act(() => focusManager.setFocused(false));
      await act(() => vi.advanceTimersByTimeAsync(NOTIFICATION_POLL_MS * 3));
      expect(countCalls(calls)).toBe(1);
    });
  });
});

describe('Header', () => {
  it.each([
    ['customer', true],
    ['dealer', true],
    ['admin', false],
  ])('shows the bell for a %s: %s', async (role, shown) => {
    stubApi({ counts: [0] });
    renderWithApp(<Header />, { user: { id: 'u1', role, fullName: 'Test User' } });
    await screen.findByTestId('account-menu-button');
    expect(Boolean(screen.queryByTestId('header-notifications'))).toBe(shown);
  });
});

describe('NotificationsPage', () => {
  it('lists notifications with the unread count and pages in the URL', async () => {
    const calls = stubApi({ total: 45 });
    const { router } = renderWithApp(<NotificationsPage />, { path: '/notifications' });
    expect(await screen.findByTestId('notifications-list')).toBeTruthy();
    expect(screen.getByText('1 unread')).toBeTruthy();
    expect(calls).toContain('GET /notifications?page=1&pageSize=20');

    await userEvent.click(screen.getByTestId('notifications-pages-next'));
    await waitFor(() => expect(router.state.location.search).toBe('?page=2'));
    await waitFor(() => expect(calls).toContain('GET /notifications?page=2&pageSize=20'));
  });

  it('marks all read with a toast', async () => {
    const calls = stubApi();
    renderWithApp(<NotificationsPage />, { path: '/notifications' });
    await userEvent.click(await screen.findByTestId('notifications-page-read-all'));
    expect(await screen.findByText('All notifications marked read.')).toBeTruthy();
    expect(calls).toContain('POST /notifications/read-all');
  });

  it('shows the empty state', async () => {
    stubApi({ items: [] });
    renderWithApp(<NotificationsPage />, { path: '/notifications' });
    expect(await screen.findByTestId('notifications-empty')).toBeTruthy();
    expect(screen.queryByTestId('notifications-page-read-all')).toBeNull();
  });
});
