import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderWithApp } from '../../test/render.jsx';
import { FavouriteButton } from './FavouriteButton.jsx';
import { SavedPage } from './SavedPage.jsx';

const json = (status, body) => new Response(JSON.stringify(body), { status });

const customer = { id: 'u1', role: 'customer', fullName: 'Ayesha Malik', email: 'a@mail.test' };
const dealer = { ...customer, role: 'dealer' };

const car = {
  id: 'c1',
  make: 'Honda',
  model: 'Civic',
  variant: 'Oriel',
  year: 2023,
  category: 'sedan',
  transmission: 'automatic',
  fuel: 'petrol',
  seats: 5,
  bags: 2,
  city: 'Lahore',
  pickupArea: 'Gulberg',
  pricePerDay: 11000,
  driverOption: 'self',
  instantBook: true,
  greatDeal: false,
  avgRating: null,
  reviewCount: 0,
  tripCount: 0,
  cover: null,
  quote: null,
  dealership: {
    id: 'd1',
    businessName: 'Prestige Rentals',
    logoUrl: null,
    area: 'Gulberg',
    city: 'Lahore',
  },
};

/**
 * Fake favourites API. `saveResult` is a promise for the PUT response, so a test
 * can look at the heart while the request is still out.
 */
function stubApi({ saved = [], saveResult } = {}) {
  const calls = [];
  let list = [...saved];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const path = String(url).replace('/api', '');
      calls.push(`${init.method ?? 'GET'} ${path}`);
      if (path === '/favourites') return json(200, { items: list, total: list.length });
      if (init.method === 'PUT') {
        if (saveResult) return saveResult;
        list = [car, ...list];
      }
      if (init.method === 'DELETE') list = list.filter((item) => !path.endsWith(item.id));
      return new Response(null, { status: 204 });
    }),
  );
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe('FavouriteButton', () => {
  it('fills at once and saves the car', async () => {
    const calls = stubApi();
    const user = userEvent.setup();
    renderWithApp(<FavouriteButton car={car} />, { user: customer });
    const heart = await screen.findByRole('button', { name: 'Save 2023 Honda Civic Oriel' });

    await user.click(heart);
    await waitFor(() => expect(heart.getAttribute('aria-pressed')).toBe('true'));
    expect(calls).toContain('PUT /favourites/c1');
  });

  it('goes back and says so when saving fails', async () => {
    let fail;
    const saveResult = new Promise((resolve) => {
      fail = () => resolve(json(500, { error: 'Something went wrong.', code: 'INTERNAL' }));
    });
    stubApi({ saveResult });
    const user = userEvent.setup();
    renderWithApp(<FavouriteButton car={car} />, { user: customer });
    const heart = await screen.findByTestId('favourite-c1');

    await user.click(heart);
    // Filled while the request is still out.
    await waitFor(() => expect(heart.getAttribute('aria-pressed')).toBe('true'));
    fail();
    await waitFor(() => expect(heart.getAttribute('aria-pressed')).toBe('false'));
    expect(await screen.findByText(/We could not save this car/)).toBeTruthy();
  });

  it('removes a saved car', async () => {
    const calls = stubApi({ saved: [car] });
    const user = userEvent.setup();
    renderWithApp(<FavouriteButton car={car} />, { user: customer });
    const heart = await screen.findByRole('button', {
      name: 'Remove 2023 Honda Civic Oriel from saved cars',
    });
    await user.click(heart);
    await waitFor(() => expect(heart.getAttribute('aria-pressed')).toBe('false'));
    expect(calls).toContain('DELETE /favourites/c1');
  });

  it('sends guests to log in', async () => {
    const calls = stubApi();
    const user = userEvent.setup();
    const { router } = renderWithApp(
      [
        { path: '/cars/c1', element: <FavouriteButton car={car} /> },
        { path: '/login', element: <p>Log in</p> },
      ],
      { path: '/cars/c1', user: null },
    );
    await user.click(screen.getByTestId('favourite-c1'));
    expect(router.state.location.pathname).toBe('/login');
    expect(calls.filter((call) => call.includes('/favourites'))).toEqual([]);
  });

  it('is not shown to dealers', () => {
    stubApi();
    renderWithApp(<FavouriteButton car={car} />, { user: dealer });
    expect(screen.queryByTestId('favourite-c1')).toBeNull();
  });
});

describe('SavedPage', () => {
  it('lists saved cars', async () => {
    stubApi({ saved: [car] });
    renderWithApp(<SavedPage />, { user: customer });
    expect(await screen.findByTestId('saved-list')).toBeTruthy();
    expect(screen.getByText('1 car')).toBeTruthy();
    expect(document.title).toMatch('Saved cars');
  });

  it('points to search when nothing is saved', async () => {
    stubApi();
    renderWithApp(<SavedPage />, { user: customer });
    expect(await screen.findByTestId('saved-empty')).toBeTruthy();
    expect(screen.getByTestId('saved-empty-find').getAttribute('href')).toBe('/cars');
  });
});
