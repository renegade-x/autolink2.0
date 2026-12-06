import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithApp } from '../../test/render.jsx';
import { CompareCheckbox } from './CompareCheckbox.jsx';
import { COMPARE_STORAGE_KEY } from './CompareContext.jsx';
import { ComparePage } from './ComparePage.jsx';
import { COMPARE_ROWS, evaluateRow } from './compareRows.js';
import { CompareTray } from './CompareTray.jsx';

const json = (status, body) => new Response(JSON.stringify(body), { status });

const car = (n, overrides = {}) => ({
  id: `c${n}`,
  make: 'Toyota',
  model: `Corolla ${n}`,
  variant: null,
  year: 2022,
  category: 'sedan',
  transmission: 'automatic',
  fuel: 'petrol',
  seats: 5,
  bags: 2,
  pricePerDay: 9000,
  driverOption: 'self',
  driverFeePerDay: null,
  weeklyDiscountPct: 0,
  monthlyDiscountPct: 0,
  depositAmount: 30000,
  kmPerDay: 200,
  extraKmFee: 15,
  instantBook: true,
  avgRating: null,
  reviewCount: 0,
  cover: null,
  features: [],
  rules: [],
  ...overrides,
});

const row = (key) => COMPARE_ROWS.find((r) => r.key === key);

beforeEach(() => window.sessionStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('evaluateRow', () => {
  it('marks the lowest price as best', () => {
    const cars = [car(1, { pricePerDay: 9000 }), car(2, { pricePerDay: 7000 })];
    const { best, differs } = evaluateRow(row('price'), cars);
    expect([...best]).toEqual(['c2']);
    expect(differs).toBe(true);
  });

  it('marks the highest km allowance as best, every car on a tie for top', () => {
    const cars = [car(1, { kmPerDay: 250 }), car(2, { kmPerDay: 250 }), car(3)];
    expect([...evaluateRow(row('kmPerDay'), cars).best]).toEqual(['c1', 'c2']);
  });

  it('marks nothing when every value is the same', () => {
    const { best, differs } = evaluateRow(row('deposit'), [car(1), car(2)]);
    expect(best.size).toBe(0);
    expect(differs).toBe(false);
  });

  it('ignores cars without reviews when ranking ratings', () => {
    const cars = [
      car(1),
      car(2, { avgRating: 4.2, reviewCount: 3 }),
      car(3, { avgRating: 4.8, reviewCount: 9 }),
    ];
    const { values, best } = evaluateRow(row('rating'), cars);
    expect(values).toEqual(['New', '4.2 (3 reviews)', '4.8 (9 reviews)']);
    expect([...best]).toEqual(['c3']);
  });

  it('treats the same features in another order as no difference', () => {
    const ac = { name: 'Air conditioning' };
    const abs = { name: 'ABS brakes' };
    const cars = [car(1, { features: [ac, abs] }), car(2, { features: [abs, ac] })];
    expect(evaluateRow(row('features'), cars).differs).toBe(false);
  });
});

function Picker({ cars }) {
  return (
    <>
      {cars.map((c) => (
        <CompareCheckbox key={c.id} car={c} />
      ))}
      <CompareTray />
    </>
  );
}

describe('CompareTray', () => {
  const four = [car(1), car(2), car(3), car(4)];

  it('stops a fourth pick and says why', async () => {
    const user = userEvent.setup();
    renderWithApp(<Picker cars={four} />);
    for (const c of four) await user.click(screen.getByTestId(`compare-toggle-${c.id}`));

    expect(screen.getByTestId('compare-toggle-c4').checked).toBe(false);
    const tray = screen.getByTestId('compare-tray');
    expect(within(tray).getAllByTestId(/^compare-tray-pick-/)).toHaveLength(3);
    expect(screen.getByTestId('compare-tray-status').textContent).toMatch(
      'You can compare up to 3 cars',
    );
    expect(screen.getByTestId('compare-tray-go').getAttribute('href')).toBe(
      '/compare?ids=c1,c2,c3',
    );
  });

  it('needs two cars before it can compare', async () => {
    const user = userEvent.setup();
    renderWithApp(<Picker cars={four} />);
    await user.click(screen.getByTestId('compare-toggle-c1'));
    expect(screen.getByTestId('compare-tray-go').disabled).toBe(true);
    expect(screen.getByTestId('compare-tray-status').textContent).toBe(
      'Pick one more car to compare',
    );
  });

  it('keeps picks in session storage for the next page', async () => {
    const user = userEvent.setup();
    const first = renderWithApp(<Picker cars={four} />);
    await user.click(screen.getByTestId('compare-toggle-c2'));
    expect(JSON.parse(window.sessionStorage.getItem(COMPARE_STORAGE_KEY))).toEqual([
      { id: 'c2', title: '2022 Toyota Corolla 2', coverUrl: null },
    ]);
    first.unmount();

    renderWithApp(<Picker cars={four} />);
    expect(screen.getByTestId('compare-toggle-c2').checked).toBe(true);
    expect(screen.getByTestId('compare-tray-pick-c2')).toBeTruthy();
  });
});

function stubCompare(status, body) {
  const calls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) => {
      calls.push(String(url).replace('/api', ''));
      return json(status, body);
    }),
  );
  return calls;
}

const comparePage = () => [{ path: '/compare', element: <ComparePage /> }];

describe('ComparePage', () => {
  const cars = [
    car(1, { pricePerDay: 12000 }),
    car(2, { pricePerDay: 8000 }),
    car(3, { pricePerDay: 9500 }),
  ];

  it('shows the cars from the link, the best price highlighted', async () => {
    const calls = stubCompare(200, { vehicles: cars, missing: [] });
    renderWithApp(comparePage(), { path: '/compare?ids=c1,c2,c3', user: null });

    expect(await screen.findByTestId('compare-car-c1')).toBeTruthy();
    expect(calls[0]).toBe('/vehicles/compare?ids=c1%2Cc2%2Cc3');
    expect(screen.getByTestId('compare-cell-price-c2').dataset.best).toBe('true');
    expect(screen.getByTestId('compare-cell-price-c1').dataset.best).toBeUndefined();
    expect(
      within(screen.getByTestId('compare-cell-price-c2')).getByText('(best value)'),
    ).toBeTruthy();
    expect(document.title).toMatch('Compare cars');
  });

  it('hides matching rows with "Show differences only" and keeps it in the URL', async () => {
    stubCompare(200, { vehicles: cars, missing: [] });
    const user = userEvent.setup();
    const { router } = renderWithApp(comparePage(), { path: '/compare?ids=c1,c2,c3' });
    await screen.findByTestId('compare-table');
    expect(screen.getByTestId('compare-row-cancellation')).toBeTruthy();

    await user.click(screen.getByTestId('compare-differences'));
    expect(screen.queryByTestId('compare-row-cancellation')).toBeNull();
    expect(screen.queryByTestId('compare-row-seats')).toBeNull();
    expect(screen.getByTestId('compare-row-price')).toBeTruthy();
    expect(router.state.location.search).toBe('?ids=c1%2Cc2%2Cc3&diff=1');
  });

  it('drops a removed car from the link', async () => {
    stubCompare(200, { vehicles: cars, missing: [] });
    const user = userEvent.setup();
    const { router } = renderWithApp(comparePage(), { path: '/compare?ids=c1,c2,c3' });
    await user.click(await screen.findByTestId('compare-remove-c2'));
    expect(new URLSearchParams(router.state.location.search).get('ids')).toBe('c1,c3');
  });

  it('asks for more cars when the link has fewer than two', async () => {
    const calls = stubCompare(200, { vehicles: [], missing: [] });
    renderWithApp(comparePage(), { path: '/compare?ids=c1' });
    expect(await screen.findByTestId('compare-too-few')).toBeTruthy();
    expect(calls).toEqual([]);
  });

  it('explains a link the API refuses', async () => {
    stubCompare(422, { error: 'Check the highlighted fields.', code: 'VALIDATION_ERROR' });
    renderWithApp(comparePage(), { path: '/compare?ids=c1,c2,c3,c4' });
    expect(await screen.findByTestId('compare-invalid')).toBeTruthy();
  });

  it('says when a car in the link is no longer available', async () => {
    stubCompare(200, { vehicles: cars.slice(0, 2), missing: ['c9'] });
    renderWithApp(comparePage(), { path: '/compare?ids=c1,c2,c9' });
    expect((await screen.findByTestId('compare-missing')).textContent).toMatch(
      'One car in this link is no longer available.',
    );
    await waitFor(() => expect(screen.getAllByTestId(/^compare-car-c\d$/)).toHaveLength(2));
  });
});
