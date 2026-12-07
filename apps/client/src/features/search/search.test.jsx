import { addDaysToDate, quote, todayInKarachi } from '@autolink/shared';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DateRangePicker, PriceBreakdown } from '../../components/ui/index.js';
import { routes } from '../../router.jsx';
import { renderWithApp } from '../../test/render.jsx';
import { readSearch, searchToParams } from './searchParams.js';

const json = (status, body) => new Response(JSON.stringify(body), { status });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('search URL state', () => {
  const today = todayInKarachi();
  const from = addDaysToDate(today, 3);
  const to = addDaysToDate(today, 6);

  it('reads a valid search and drops bad values instead of failing', () => {
    const state = readSearch(
      new URLSearchParams({
        city: 'Lahore',
        from,
        to,
        category: 'suv,boat',
        sort: 'cheapest',
        seatsMin: '5',
      }),
    );
    expect(state).toMatchObject({ city: 'Lahore', from, to, seatsMin: 5, sort: 'recommended' });
    expect(state.category).toBeUndefined();
  });

  it('drops both dates when one is in the past or missing', () => {
    const past = readSearch(new URLSearchParams({ from: addDaysToDate(today, -2), to }));
    expect(past.from).toBeUndefined();
    expect(past.to).toBeUndefined();
    expect(readSearch(new URLSearchParams({ from })).from).toBeUndefined();
  });

  it('writes short URLs: no defaults, lists comma-separated', () => {
    const params = searchToParams({
      city: 'Karachi',
      category: ['suv', 'van'],
      features: [],
      sort: 'recommended',
      page: 1,
      pageSize: 12,
      instantBook: true,
    });
    expect(params.toString()).toBe('city=Karachi&category=suv%2Cvan&instantBook=true');
  });
});

/** Holds the picker's value the way a page does. */
function Picker({ today, unavailable = [], onChange = () => {} }) {
  const [value, setValue] = useState({});
  return (
    <DateRangePicker
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
      today={today}
      unavailable={unavailable}
      numberOfMonths={2}
      testIdPrefix="t"
    />
  );
}

const day = (date) => screen.getByTestId(`t-day-${date}`);

describe('DateRangePicker', () => {
  const today = '2026-12-06';

  it('disables past days and booked or blocked days', () => {
    render(<Picker today={today} unavailable={[{ from: '2026-12-20', to: '2026-12-22' }]} />);
    expect(day('2026-12-05').disabled).toBe(true);
    expect(day('2026-12-06').disabled).toBe(false);
    expect(day('2026-12-21').disabled).toBe(true);
    expect(day('2026-12-23').disabled).toBe(false);
  });

  it('allows at most 30 days once a pickup is chosen', async () => {
    render(<Picker today={today} />);
    await userEvent.click(day('2026-12-10'));
    expect(day('2027-01-08').disabled).toBe(false); // day 30
    expect(day('2027-01-09').disabled).toBe(true); // day 31
    expect(screen.getByTestId('t-summary').textContent).toBe('Pick a return date, up to 30 days.');
  });

  it('reports the range and its length in whole days', async () => {
    const onChange = vi.fn();
    render(<Picker today={today} onChange={onChange} />);
    await userEvent.click(day('2026-12-10'));
    await userEvent.click(day('2026-12-12'));
    expect(onChange).toHaveBeenLastCalledWith({ from: '2026-12-10', to: '2026-12-12' });
    expect(screen.getByTestId('t-summary').textContent).toBe('3 days selected');
  });

  it('does not let a range cross a booked day', async () => {
    const onChange = vi.fn();
    render(
      <Picker
        today={today}
        unavailable={[{ from: '2026-12-15', to: '2026-12-15' }]}
        onChange={onChange}
      />,
    );
    await userEvent.click(day('2026-12-10'));
    await userEvent.click(day('2026-12-18'));
    expect(onChange).toHaveBeenLastCalledWith({ from: '2026-12-18', to: undefined });
  });

  it('focuses today when asked to, so keyboard users land in the grid', () => {
    render(
      <DateRangePicker value={{}} onChange={() => {}} today={today} testIdPrefix="t" autoFocus />,
    );
    // DayPicker picks the date (its own clock decides "today"); it must be a day button.
    expect(document.activeElement.dataset.testid).toMatch(/^t-day-\d{4}-\d{2}-\d{2}$/);
  });

  it('moves between months with buttons that carry test ids', async () => {
    render(<Picker today={today} />);
    expect(screen.getByTestId('t-previous-month').getAttribute('aria-disabled')).toBe('true');
    await userEvent.click(screen.getByTestId('t-next-month'));
    expect(day('2027-02-01')).toBeTruthy();
  });
});

describe('PriceBreakdown', () => {
  const vehicle = {
    pricePerDay: 7000,
    driverOption: 'both',
    driverFeePerDay: 2500,
    weeklyDiscountPct: 10,
    monthlyDiscountPct: 25,
    depositAmount: 40000,
    kmPerDay: 200,
    extraKmFee: 20,
  };

  it('shows car, weekly discount, driver and total from the shared quote', () => {
    const q = quote({ vehicle, from: '2026-12-10', to: '2026-12-16', withDriver: true });
    render(<PriceBreakdown quote={q} />);
    expect(screen.getByTestId('price-car').textContent).toContain('Rs 49,000');
    expect(screen.getByTestId('price-discount').textContent).toMatch(
      /Weekly discount \(10%\).*Rs 4,900/,
    );
    expect(screen.getByTestId('price-driver').textContent).toContain('Rs 17,500');
    expect(screen.getByTestId('price-total').textContent).toContain('Rs 61,600');
    expect(screen.getByTestId('price-deposit').textContent).toContain('Rs 40,000');
    expect(screen.getByTestId('price-km').textContent).toContain('1,400 km included');
  });

  it('names the monthly discount from 28 days and hides empty rows', () => {
    const q = quote({ vehicle, from: '2026-12-01', to: '2026-12-28' });
    render(<PriceBreakdown quote={q} />);
    expect(screen.getByTestId('price-discount').textContent).toContain('Monthly discount (25%)');
    expect(screen.queryByTestId('price-driver')).toBeNull();
  });

  it('leaves the discount row out for short trips', () => {
    const q = quote({ vehicle, from: '2026-12-01', to: '2026-12-03' });
    render(<PriceBreakdown quote={q} />);
    expect(screen.queryByTestId('price-discount')).toBeNull();
  });
});

const card = (id, overrides = {}) => ({
  id,
  make: 'Toyota',
  model: 'Corolla',
  variant: null,
  year: 2022,
  category: 'sedan',
  transmission: 'automatic',
  fuel: 'petrol',
  seats: 5,
  bags: 3,
  city: 'Lahore',
  pricePerDay: 9000,
  instantBook: false,
  greatDeal: false,
  avgRating: null,
  reviewCount: 0,
  tripCount: 0,
  cover: null,
  dealership: {
    id: 'd1',
    businessName: 'Prestige Rentals',
    logoUrl: null,
    area: 'Gulberg',
    city: 'Lahore',
  },
  quote: null,
  ...overrides,
});

describe('ResultsPage', () => {
  /** Answers GET /vehicles from the query and records each query string. */
  function mockSearch(answer) {
    const queries = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        const parsed = new URL(url, 'http://test');
        if (parsed.pathname === '/api/vehicles') {
          queries.push(parsed.search);
          return json(200, answer(parsed.searchParams));
        }
        if (parsed.pathname === '/api/auth/me') return json(200, { user: null });
        return json(404, { error: 'Not found', code: 'NOT_FOUND' });
      }),
    );
    return queries;
  }

  it('loads the first photo at once and the rest lazily', async () => {
    const photo = (id) => ({
      urls: { 400: `/uploads/${id}-400.webp`, 800: `/uploads/${id}-800.webp` },
    });
    mockSearch(() => ({
      items: [card('c1', { cover: photo('c1') }), card('c2', { cover: photo('c2') })],
      page: 1,
      pageSize: 12,
      total: 2,
    }));
    renderWithApp(routes, { path: '/cars?city=Lahore', user: null });
    const [first, second] = (await screen.findByTestId('results-grid')).querySelectorAll('img');
    expect(first.getAttribute('loading')).toBe('eager');
    expect(first.getAttribute('fetchpriority')).toBe('high');
    expect(second.getAttribute('loading')).toBe('lazy');
    expect(second.getAttribute('fetchpriority')).toBeNull();
  });

  it('shows trip totals, puts filters in the URL and resets from the empty state', async () => {
    const from = addDaysToDate(todayInKarachi(), 2);
    const to = addDaysToDate(todayInKarachi(), 4);
    const priced = quote({
      vehicle: {
        ...card('c1'),
        driverOption: 'self',
        weeklyDiscountPct: 0,
        monthlyDiscountPct: 0,
        depositAmount: 0,
        kmPerDay: 200,
        extraKmFee: 0,
      },
      from,
      to,
    });
    const queries = mockSearch((params) =>
      params.get('instantBook')
        ? { items: [], page: 1, pageSize: 12, total: 0 }
        : { items: [card('c1', { quote: priced })], page: 1, pageSize: 12, total: 1 },
    );
    const { router } = renderWithApp(routes, {
      path: `/cars?city=Lahore&from=${from}&to=${to}`,
      user: null,
    });

    const price = await screen.findByTestId('car-card-c1-price');
    expect(price.textContent).toContain('Rs 27,000');
    expect(price.textContent).toContain('total for 3 days');
    expect(screen.getByTestId('car-card-c1-link').getAttribute('href')).toBe(
      `/cars/c1?from=${from}&to=${to}`,
    );

    await userEvent.click(screen.getByTestId('filter-instant-book'));
    expect(await screen.findByTestId('results-empty')).toBeTruthy();
    expect(router.state.location.search).toContain('instantBook=true');
    expect(queries.at(-1)).toContain('instantBook=true');

    await userEvent.click(screen.getByTestId('results-reset'));
    await waitFor(() => expect(router.state.location.search).not.toContain('instantBook'));
    expect(router.state.location.search).toContain('city=Lahore');
    expect(await screen.findByTestId('car-card-c1')).toBeTruthy();
  });

  it('offers a reset that does something when no filters are on (bug B25)', async () => {
    const from = addDaysToDate(todayInKarachi(), 2);
    const to = addDaysToDate(todayInKarachi(), 4);
    mockSearch((params) =>
      params.get('city')
        ? { items: [], page: 1, pageSize: 12, total: 0 }
        : { items: [card('c1')], page: 1, pageSize: 12, total: 1 },
    );
    const { router } = renderWithApp(routes, {
      path: `/cars?city=Multan&from=${from}&to=${to}&driver=driver`,
      user: null,
    });

    // The empty result comes from the city and dates, so "Clear filters" would change nothing.
    expect(await screen.findByTestId('results-empty')).toBeTruthy();
    expect(screen.queryByTestId('filter-clear-all')).toBeNull();
    const reset = screen.getByTestId('results-reset');
    expect(reset.textContent).toBe('Show all cars');

    await userEvent.click(reset);
    await waitFor(() => expect(router.state.location.search).toBe('?driver=driver'));
    expect(await screen.findByTestId('car-card-c1')).toBeTruthy();
  });

  it('shows no reset when nothing is set to clear', async () => {
    mockSearch(() => ({ items: [], page: 1, pageSize: 12, total: 0 }));
    renderWithApp(routes, { path: '/cars', user: null });
    expect(await screen.findByTestId('results-empty')).toBeTruthy();
    expect(screen.queryByTestId('results-reset')).toBeNull();
  });
});
