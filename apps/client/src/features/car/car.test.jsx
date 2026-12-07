import { addDaysToDate, todayInKarachi } from '@autolink/shared';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { routes } from '../../router.jsx';
import { renderWithApp } from '../../test/render.jsx';

const json = (body) => new Response(JSON.stringify(body), { status: 200 });

const photo = (id) => ({
  id,
  urls: {
    400: `/uploads/${id}-400.webp`,
    800: `/uploads/${id}-800.webp`,
    1600: `/uploads/${id}-1600.webp`,
  },
});

const VEHICLE = {
  id: 'v1',
  make: 'Honda',
  model: 'Civic',
  year: 2023,
  city: 'Lahore',
  pickupArea: 'Gulberg',
  pricePerDay: 16000,
  driverOption: 'both',
  driverFeePerDay: 3000,
  weeklyDiscountPct: 0,
  monthlyDiscountPct: 0,
  depositAmount: 65000,
  kmPerDay: 150,
  extraKmFee: 15,
  instantBook: true,
  features: [],
  rules: [],
  avgRating: null,
  reviewCount: 0,
  dealership: { id: 'd1', businessName: 'Prestige Rentals', area: 'Gulberg', city: 'Lahore' },
};

function stubApi(images) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) => {
      const path = String(url);
      if (path.includes('/availability')) return json({ unavailable: [] });
      if (path.includes('/similar')) return json({ items: [] });
      if (path.includes('/reviews')) return json({ items: [], page: 1, pageSize: 5, total: 0 });
      if (path.includes('/quotes')) return json({ quote: null, available: true });
      if (path.endsWith('/vehicles/v1')) return json({ vehicle: { ...VEHICLE, images } });
      return json({});
    }),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('car page', () => {
  it('picks a whole range in place: no scroll, picker stays open (bugs B20, B22)', async () => {
    stubApi([photo('p1')]);
    const { router } = renderWithApp(routes, { path: '/cars/v1', user: null });
    await screen.findByTestId('book-card');
    const scrollTo = vi.spyOn(window, 'scrollTo');

    await userEvent.click(screen.getByTestId('book-driver-driver'));
    await waitFor(() => expect(router.state.location.search).toContain('driver=driver'));

    await userEvent.click(screen.getByTestId('book-dates'));
    const from = addDaysToDate(todayInKarachi(), 3);
    const to = addDaysToDate(todayInKarachi(), 5);
    await userEvent.click(await screen.findByTestId(`book-calendar-day-${from}`));
    // Half a range stays in the picker, not the URL (bug B22).
    expect(router.state.location.search).not.toContain('from=');
    await userEvent.click(screen.getByTestId(`book-calendar-day-${to}`));
    await waitFor(() => expect(router.state.location.search).toContain(`from=${from}&to=${to}`));

    expect(scrollTo).not.toHaveBeenCalled();
    expect(screen.getByTestId('book-dates-panel')).toBeTruthy();
  });

  it('puts the booking card beside a single photo, not below it (bug B21)', async () => {
    stubApi([photo('p1')]);
    renderWithApp(routes, { path: '/cars/v1', user: null });
    const card = await screen.findByTestId('book-card');
    const gallery = screen.getByTestId('gallery');
    // Same grid row on large screens: the gallery is in the main column, the card in the side column.
    expect(gallery.closest('[data-testid="car-main"]')).not.toBeNull();
    expect(card.closest('[data-testid="car-main"]')).toBeNull();
    expect(screen.getByTestId('gallery-photo-0').parentElement.className).toContain(
      'lg:col-span-3',
    );
  });

  it('puts the booking card after the specs and before the reviews (bug B24)', async () => {
    stubApi([photo('p1')]);
    renderWithApp(routes, { path: '/cars/v1', user: null });
    const card = await screen.findByTestId('book-card');
    const title = screen.getByTestId('car-title');
    const reviews = screen.getByRole('heading', { name: 'Reviews' });
    // Below lg the page is one column in DOM order, so this order is what phones see.
    expect(title.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(card.compareDocumentPosition(reviews) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('keeps the cover and two side photos when there are three or more', async () => {
    stubApi([photo('p1'), photo('p2'), photo('p3')]);
    renderWithApp(routes, { path: '/cars/v1', user: null });
    await screen.findByTestId('book-card');
    expect(screen.getByTestId('gallery-photo-0').parentElement.className).toContain(
      'lg:col-span-2',
    );
    expect(screen.getByTestId('gallery-photo-2')).toBeTruthy();
  });
});
