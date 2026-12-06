import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AccountMenu } from '../../components/layout/AccountMenu.jsx';
import { NotFoundPage } from '../../pages/NotFoundPage.jsx';
import { routes } from '../../router.jsx';
import { renderWithApp } from '../../test/render.jsx';
import { RequireRole } from './guards.jsx';
import { LoginPage } from './LoginPage.jsx';
import { loginPathFor, pathAfterLogin, safeNextPath } from './redirects.js';

const customer = { id: 'c1', fullName: 'Ayesha Malik', email: 'a@mail.test', role: 'customer' };
const dealer = { ...customer, id: 'd1', role: 'dealer' };
const admin = { ...customer, id: 'a1', role: 'admin' };

/** Replies to fetch calls with these JSON responses, in order. */
function mockFetch(...responses) {
  const fn = vi.fn();
  for (const { status, body } of responses) {
    fn.mockResolvedValueOnce(new Response(body ? JSON.stringify(body) : null, { status }));
  }
  vi.stubGlobal('fetch', fn);
  return fn;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('redirect rules (PRD 5.1)', () => {
  it.each([
    [customer, '/cars/abc?from=2027-01-10', '/cars/abc?from=2027-01-10'],
    [customer, null, '/'],
    [dealer, '/cars/abc', '/dealer'],
    [dealer, '/dealer/requests', '/dealer/requests'],
    [admin, '/dealer', '/admin'],
    [admin, '/admin/users', '/admin/users'],
    [customer, '//evil.test/x', '/'],
    [customer, 'https://evil.test', '/'],
    [customer, '/\\evil.test', '/'],
    [customer, '/login?next=/x', '/'],
  ])('%o with next=%s → %s', (user, next, expected) => {
    expect(pathAfterLogin(user, next)).toBe(expected);
  });

  it('keeps the query string in next', () => {
    expect(loginPathFor({ pathname: '/bookings', search: '?tab=past' })).toBe(
      '/login?next=%2Fbookings%3Ftab%3Dpast',
    );
    expect(safeNextPath('/dealerships')).toBe('/dealerships');
  });
});

describe('RequireRole', () => {
  const routes = [
    {
      path: '/dealer',
      element: (
        <RequireRole roles={['dealer']}>
          <p>Dashboard</p>
        </RequireRole>
      ),
    },
    { path: '/login', element: <p>Login page</p> },
  ];

  it('sends guests to login with the page to return to', async () => {
    const { router } = renderWithApp(routes, { path: '/dealer', user: null });
    await screen.findByText('Login page');
    expect(router.state.location.search).toBe('?next=%2Fdealer');
  });

  it('shows the no-access page to other roles', async () => {
    renderWithApp(routes, { path: '/dealer', user: customer });
    expect(await screen.findByTestId('forbidden-page')).toBeTruthy();
  });

  it('lets the right role in', async () => {
    renderWithApp(routes, { path: '/dealer', user: dealer });
    expect(await screen.findByText('Dashboard')).toBeTruthy();
  });

  it('offers a retry instead of the login page when the session check fails', async () => {
    mockFetch(
      { status: 503, body: { error: 'Service unavailable', code: 'NOT_READY' } },
      { status: 200, body: { user: dealer } },
    );
    const { router } = renderWithApp(routes, { path: '/dealer' });
    await userEvent.click(await screen.findByTestId('session-check-retry'));
    expect(await screen.findByText('Dashboard')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/dealer');
  });
});

describe('logout', () => {
  it('goes home from a guarded page and confirms with a toast', async () => {
    const loggedOut = { value: false };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (String(url).endsWith('/auth/logout')) {
          loggedOut.value = true;
          return new Response(null, { status: 204 });
        }
        return Response.json({ user: loggedOut.value ? null : dealer });
      }),
    );
    const routes = [
      { path: '/', element: <p>Home page</p> },
      { path: '/login', element: <p>Login page</p> },
      {
        path: '/dealer',
        element: (
          <RequireRole roles={['dealer']}>
            <AccountMenu user={dealer} />
          </RequireRole>
        ),
      },
    ];
    const { router } = renderWithApp(routes, { path: '/dealer', user: dealer });
    await userEvent.click(screen.getByTestId('account-menu-button'));
    await userEvent.click(screen.getByTestId('account-menu-logout'));
    expect(await screen.findByText('Home page')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/');
    expect(screen.getByText('You are signed out.')).toBeTruthy();
  });

  it('goes home, not to login, from a 403 page in the real route tree', async () => {
    let loggedOut = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (String(url).endsWith('/auth/logout')) {
          loggedOut = true;
          return new Response(null, { status: 204 });
        }
        return Response.json({ user: loggedOut ? null : customer });
      }),
    );
    const { router } = renderWithApp(routes, { path: '/admin', user: customer });
    await userEvent.click(await screen.findByTestId('account-menu-button'));
    await userEvent.click(screen.getByTestId('account-menu-logout'));
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(router.state.location.search).toBe('');
  });
});

describe('LoginPage', () => {
  const routes = [
    { path: '/login', element: <LoginPage /> },
    { path: '/dealer', element: <p>Dealer home</p> },
  ];

  async function submit(email, password) {
    const user = userEvent.setup();
    await user.type(screen.getByTestId('login-email'), email);
    await user.type(screen.getByTestId('login-password'), password);
    await user.click(screen.getByTestId('login-submit'));
  }

  it('validates with the shared schema before calling the API', async () => {
    const fetch = mockFetch();
    renderWithApp(routes, { path: '/login', user: null });
    await submit('not-an-email', 'x');
    expect(await screen.findByText('Enter a valid email address.')).toBeTruthy();
    expect(screen.getByTestId('login-email').getAttribute('aria-invalid')).toBe('true');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('shows the API message as written on 401', async () => {
    mockFetch({
      status: 401,
      body: { error: 'Email or password is incorrect.', code: 'INVALID_CREDENTIALS' },
    });
    renderWithApp(routes, { path: '/login', user: null });
    await submit('a@mail.test', 'Wrong12345');
    expect((await screen.findByTestId('login-error')).textContent).toBe(
      'Email or password is incorrect.',
    );
  });

  it('maps 422 details onto the fields', async () => {
    mockFetch({
      status: 422,
      body: {
        error: 'Please check the highlighted fields.',
        code: 'VALIDATION_ERROR',
        details: [{ path: 'email', message: 'Email must be at most 254 characters.' }],
      },
    });
    renderWithApp(routes, { path: '/login', user: null });
    await submit('a@mail.test', 'Password1');
    expect(await screen.findByText('Email must be at most 254 characters.')).toBeTruthy();
    expect(screen.queryByTestId('login-error')).toBeNull();
  });

  it('sends a dealer to the dashboard and sends remember me', async () => {
    const fetch = mockFetch({ status: 200, body: { user: dealer } });
    const { router } = renderWithApp(routes, { path: '/login?next=/cars/x', user: null });
    await userEvent.click(screen.getByTestId('login-remember'));
    await submit('Imran@Prestige.test', 'Dealer123');
    await waitFor(() => expect(router.state.location.pathname).toBe('/dealer'));
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe('/api/auth/login');
    expect(init.credentials).toBe('include');
    expect(JSON.parse(init.body)).toEqual({
      email: 'imran@prestige.test',
      password: 'Dealer123',
      remember: true,
    });
  });

  it('shows a friendly message when the network fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    renderWithApp(routes, { path: '/login', user: null });
    await submit('a@mail.test', 'Password1');
    expect((await screen.findByTestId('login-error')).textContent).toBe(
      'We could not reach AutoLink. Check your connection and try again.',
    );
  });
});

describe('NotFoundPage', () => {
  it('names the missing address, sets the title and links home', async () => {
    renderWithApp([{ path: '*', element: <NotFoundPage /> }], {
      path: '/no/such/page',
      user: null,
    });
    expect((await screen.findByTestId('not-found-path')).textContent).toBe('/no/such/page');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Wrong turn');
    expect(document.title).toBe('Page not found · AutoLink');
    expect(screen.getByTestId('not-found-home').getAttribute('href')).toBe('/');
    expect(screen.queryByTestId('not-found-area')).toBeNull();
  });

  it('offers a dealer their dashboard', async () => {
    renderWithApp([{ path: '*', element: <NotFoundPage /> }], { path: '/x', user: dealer });
    expect((await screen.findByTestId('not-found-area')).getAttribute('href')).toBe('/dealer');
  });
});
