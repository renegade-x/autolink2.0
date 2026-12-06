import { addDaysToDate, EARNINGS_CSV_COLUMNS, todayInKarachi } from '@autolink/shared';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { BarChart, StatCard } from '../../components/ui/index.js';
import { renderWithApp } from '../../test/render.jsx';
import { BlackoutList } from '../fleet/steps/BlackoutList.jsx';
import { CalendarPage } from './CalendarPage.jsx';
import { barColumns, calendarWindow, shiftWindow, weekStart } from './calendarRange.js';
import { EarningsPage } from './EarningsPage.jsx';
import { OverviewPage } from './OverviewPage.jsx';

const json = (status, body) => new Response(JSON.stringify(body), { status });
const dealer = { id: 'u2', role: 'dealer', fullName: 'Imran Qureshi', email: 'i@mail.test' };
const TODAY = todayInKarachi();
const day = (n) => addDaysToDate(TODAY, n);

const civic = {
  id: 'c1',
  make: 'Honda',
  model: 'Civic',
  variant: null,
  year: 2023,
  status: 'active',
};
const swift = {
  id: 'c2',
  make: 'Suzuki',
  model: 'Swift',
  variant: null,
  year: 2021,
  status: 'paused',
};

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

const months = (values) => values.map(([month, total]) => ({ month, total, trips: total ? 1 : 0 }));

const overview = {
  today: TODAY,
  stats: {
    pendingRequests: 2,
    pickupsToday: 1,
    returnsToday: 0,
    utilisation: { pct: 11, bookedDays: 10, availableDays: 88 },
    earnings: { thisMonth: 71500, lastMonth: 135000, changePct: -47 },
    rating: { count: 2, average: 3.5 },
  },
  agenda: [
    {
      bookingId: 'b1',
      reference: 'AL-AAAAAA',
      status: 'confirmed',
      startDate: TODAY,
      endDate: day(2),
      withDriver: true,
      vehicle: civic,
      customer: { fullName: 'Ayesha Malik', phone: '+923001234567' },
    },
  ],
  alerts: [
    {
      kind: 'request_expiring',
      bookingId: 'b9',
      reference: 'AL-BBBBBB',
      createdAt: new Date(Date.now() - 23 * 3600_000).toISOString(),
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      vehicle: civic,
    },
    { kind: 'low_rating', reviewId: 'r1', rating: 2, replied: false, vehicle: civic },
    { kind: 'no_photos', vehicle: swift },
  ],
};

const calendarData = (bars = []) => ({
  from: weekStart(TODAY),
  to: addDaysToDate(weekStart(TODAY), 6),
  days: Array.from({ length: 7 }, (_, i) => addDaysToDate(weekStart(TODAY), i)),
  today: TODAY,
  vehicles: [civic, swift],
  bars,
});

describe('calendarRange', () => {
  it('starts weeks on Monday and shifts by a week or a month', () => {
    expect(weekStart('2026-12-13')).toBe('2026-12-07');
    expect(weekStart('2026-12-07')).toBe('2026-12-07');
    expect(calendarWindow('week', '2026-12-10')).toEqual({ from: '2026-12-07', to: '2026-12-13' });
    expect(calendarWindow('month', '2026-12-10')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(shiftWindow('week', '2026-12-10', 1)).toBe('2026-12-14');
    expect(shiftWindow('month', '2026-12-10', -1)).toBe('2026-11-01');
  });

  it('places bars on grid columns and marks clipped edges', () => {
    const days = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'];
    expect(barColumns({ startDate: '2026-12-08', endDate: '2026-12-09' }, days)).toEqual({
      start: 2,
      end: 4,
      clippedStart: false,
      clippedEnd: false,
    });
    expect(barColumns({ startDate: '2026-12-01', endDate: '2026-12-20' }, days)).toEqual({
      start: 1,
      end: 5,
      clippedStart: true,
      clippedEnd: true,
    });
  });
});

describe('StatCard and BarChart', () => {
  it('shows the comparison line in its tone', () => {
    render(
      <StatCard
        label="Earnings"
        value="Rs 10"
        comparison={{ text: 'Down 5%', tone: 'danger' }}
        testId="s"
      />,
    );
    expect(screen.getByTestId('s-comparison').getAttribute('class')).toContain('text-danger');
  });

  it('highlights the current bar and lists every value for screen readers', () => {
    render(
      <BarChart
        title="Earnings by month"
        data={[
          { key: '2026-11', label: 'Nov', value: 100 },
          { key: '2026-12', label: 'Dec', value: 50 },
        ]}
        highlightKey="2026-12"
        formatValue={(v) => `Rs ${v}`}
        testId="chart"
      />,
    );
    expect(
      screen.getByTestId('chart-bar-2026-12').querySelector('rect').getAttribute('class'),
    ).toContain('fill-accent-fg');
    expect(
      screen.getByTestId('chart-bar-2026-11').querySelector('rect').getAttribute('class'),
    ).toContain('fill-chart-previous');
    const table = screen.getByRole('table', { name: 'Earnings by month' });
    expect(within(table).getByRole('row', { name: 'Dec Rs 50' })).toBeTruthy();
  });
});

describe('OverviewPage', () => {
  function renderOverview() {
    stubApi({
      'GET /dealer/overview': () => json(200, overview),
      'GET /dealer/requests': () => json(200, { items: [] }),
      'GET /dealer/calendar': () => json(200, calendarData()),
      'GET /dealer/earnings': () =>
        json(200, {
          months: months([
            ['2026-11', 135000],
            ['2026-12', 71500],
          ]),
        }),
    });
    return renderWithApp(<OverviewPage />, { user: dealer });
  }

  it('shows the five stat cards with comparisons', async () => {
    renderOverview();
    expect((await screen.findByTestId('stat-pending-value')).textContent).toContain('2');
    expect(screen.getByTestId('stat-pending-comparison').textContent).toContain(
      '1 request near expiry',
    );
    expect(screen.getByTestId('stat-today-comparison').textContent).toContain(
      '1 pickup · 0 returns',
    );
    expect(screen.getByTestId('stat-utilisation-value').textContent).toContain('11%');
    expect(screen.getByTestId('stat-utilisation-comparison').textContent).toContain(
      '10 of 88 car-days booked',
    );
    expect(screen.getByTestId('stat-earnings-value').textContent).toContain('Rs 71,500');
    expect(screen.getByTestId('stat-earnings-comparison').textContent).toContain(
      'Down 47% on last month',
    );
    expect(screen.getByTestId('stat-earnings-comparison').getAttribute('class')).toContain(
      'text-danger',
    );
    expect(screen.getByTestId('stat-rating-value').textContent).toContain('3.5');
  });

  it("lists today's agenda and links each alert to where it is fixed", async () => {
    renderOverview();
    const agenda = await screen.findByTestId('agenda-b1');
    expect(agenda.textContent).toContain('Pickup: 2023 Honda Civic');
    expect(agenda.textContent).toContain('with driver');
    expect(screen.getByTestId('alert-request_expiring-b9').textContent).toMatch(
      /Request AL-BBBBBB for 2023 Honda Civic expires in/,
    );
    expect(
      within(screen.getByTestId('alert-low_rating-r1')).getByRole('link').getAttribute('href'),
    ).toBe('/dealer/reviews?vehicleId=c1');
    expect(
      within(screen.getByTestId('alert-no_photos-c2')).getByRole('link').getAttribute('href'),
    ).toBe('/dealer/fleet/c2/edit?step=4');
    expect(await screen.findByTestId('overview-requests-empty')).toBeTruthy();
  });

  it('shows an error with a retry when the overview fails', async () => {
    stubApi({ 'GET /dealer/overview': () => json(500, { error: 'Boom', code: 'INTERNAL' }) });
    renderWithApp(<OverviewPage />, { user: dealer });
    expect(await screen.findByTestId('overview-error')).toBeTruthy();
  });
});

describe('CalendarPage', () => {
  const booked = {
    id: 'b1',
    kind: 'booked',
    status: 'confirmed',
    reference: 'AL-AAAAAA',
    vehicleId: 'c1',
    startDate: day(-30),
    endDate: TODAY,
    customerName: 'Ayesha Malik',
  };
  const blackout = {
    id: 'k1',
    kind: 'blackout',
    vehicleId: 'c2',
    startDate: TODAY,
    endDate: day(40),
    reason: 'Service',
  };

  it('draws bars per car, booking bars link to the booking', async () => {
    stubApi({ 'GET /dealer/calendar': () => json(200, calendarData([booked, blackout])) });
    renderWithApp(<CalendarPage />, { user: dealer, path: '/dealer/calendar' });
    const bar = await screen.findByTestId('calendar-bar-b1');
    expect(bar.getAttribute('href')).toBe('/dealer/bookings/b1');
    expect(bar.getAttribute('aria-label')).toMatch(/Booked, AL-AAAAAA, Ayesha Malik/);
    expect(screen.getByTestId('calendar-bar-k1').getAttribute('data-kind')).toBe('blackout');
    // The car with a bar covering today has no free cell today.
    expect(screen.queryByTestId(`calendar-cell-c1-${TODAY}`)).toBeNull();
  });

  it('asks for at most 62 days and moves by week or month', async () => {
    const user = userEvent.setup();
    const calls = stubApi({ 'GET /dealer/calendar': () => json(200, calendarData()) });
    renderWithApp(<CalendarPage />, { user: dealer, path: '/dealer/calendar?date=2026-12-10' });
    await screen.findByTestId('fleet-calendar');
    expect(calls.at(-1).path).toBe('/dealer/calendar?from=2026-12-07&to=2026-12-13');
    await user.click(screen.getByTestId('calendar-next'));
    await waitFor(() =>
      expect(calls.at(-1).path).toBe('/dealer/calendar?from=2026-12-14&to=2026-12-20'),
    );
    await user.click(screen.getByTestId('calendar-view-month'));
    await waitFor(() =>
      expect(calls.at(-1).path).toBe('/dealer/calendar?from=2026-12-01&to=2026-12-31'),
    );
  });

  it('blocks a free day from the keyboard and shows a 409 as written', async () => {
    const user = userEvent.setup();
    const calls = stubApi({
      'GET /dealer/calendar': () => json(200, calendarData()),
      'POST /dealer/vehicles/c1/blocks': () =>
        json(409, {
          error: 'These dates overlap a booking or request. Choose dates the car is free.',
          code: 'BLACKOUT_OVER_BOOKING',
        }),
    });
    renderWithApp(<CalendarPage />, { user: dealer, path: '/dealer/calendar' });
    const cell = await screen.findByTestId(`calendar-cell-c1-${TODAY}`);
    cell.focus();
    await user.keyboard('{Enter}');

    const dialog = await screen.findByTestId('blackout-dialog');
    expect(within(dialog).getByTestId('calendar-blackout-form-start').value).toBe(TODAY);
    expect(within(dialog).getByTestId('calendar-blackout-form-end').value).toBe(TODAY);
    await user.click(within(dialog).getByTestId('calendar-blackout-form-submit'));
    expect(
      (await within(dialog).findByTestId('calendar-blackout-form-error')).textContent,
    ).toContain('These dates overlap a booking or request.');
    expect(calls.find((c) => c.method === 'POST').body).toEqual({
      startDate: TODAY,
      endDate: TODAY,
    });
  });

  it('selects a range by dragging across free days', async () => {
    stubApi({ 'GET /dealer/calendar': () => json(200, calendarData()) });
    renderWithApp(<CalendarPage />, { user: dealer, path: '/dealer/calendar' });
    const days = calendarData().days.filter((d) => d >= TODAY);
    if (days.length < 2) return; // Sunday: only one future day in this week.
    const first = await screen.findByTestId(`calendar-cell-c1-${days[0]}`);
    fireEvent.pointerDown(first, { button: 0, pointerId: 1 });
    fireEvent.pointerEnter(screen.getByTestId(`calendar-cell-c1-${days[1]}`));
    fireEvent.pointerUp(window);
    const dialog = await screen.findByTestId('blackout-dialog');
    expect(within(dialog).getByTestId('calendar-blackout-form-end').value).toBe(days[1]);
  });

  it('opens a blackout and removes it', async () => {
    const user = userEvent.setup();
    const calls = stubApi({
      'GET /dealer/calendar': () => json(200, calendarData([blackout])),
      'DELETE /dealer/vehicles/c2/blocks/k1': () => new Response(null, { status: 204 }),
    });
    renderWithApp(<CalendarPage />, { user: dealer, path: '/dealer/calendar' });
    await user.click(await screen.findByTestId('calendar-bar-k1'));
    expect(screen.getByTestId('blackout-details').textContent).toContain('Service');
    await user.click(screen.getByTestId('blackout-remove'));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
    await waitFor(() => expect(screen.queryByTestId('blackout-dialog')).toBeNull());
  });

  it('offers to add a car when the fleet is empty', async () => {
    stubApi({ 'GET /dealer/calendar': () => json(200, { ...calendarData(), vehicles: [] }) });
    renderWithApp(<CalendarPage />, { user: dealer, path: '/dealer/calendar' });
    expect((await screen.findByTestId('calendar-add-car')).getAttribute('href')).toBe(
      '/dealer/fleet/new',
    );
  });
});

describe('EarningsPage', () => {
  const earnings = {
    from: '2026-11-01',
    to: '2026-12-31',
    total: 101500,
    trips: 3,
    months: months([
      ['2026-11', 30000],
      ['2026-12', 71500],
    ]),
    byVehicle: [
      { vehicle: civic, total: 61500, trips: 2, days: 6 },
      { vehicle: swift, total: 40000, trips: 1, days: 4 },
    ],
    byMethod: { card: 61500, cash: 40000 },
  };

  it('shows totals, the card and cash split, the chart, by car and the CSV link', async () => {
    const calls = stubApi({ 'GET /dealer/earnings': () => json(200, earnings) });
    renderWithApp(<EarningsPage />, {
      user: dealer,
      path: '/dealer/earnings?from=2026-11-01&to=2026-12-31',
    });
    expect((await screen.findByTestId('earnings-total-value')).textContent).toContain('Rs 101,500');
    expect(calls[0].path).toBe('/dealer/earnings?from=2026-11-01&to=2026-12-31');
    expect(screen.getByTestId('earnings-card-comparison').textContent).toContain('61% of earnings');
    expect(screen.getByTestId('earnings-cash-comparison').textContent).toContain('39% of earnings');
    expect(screen.getByTestId('earnings-chart-bar-2026-11')).toBeTruthy();
    const table = screen.getByTestId('earnings-by-car');
    expect(within(table).getAllByRole('row')[1].textContent).toContain('2023 Honda Civic');
    expect(screen.getByTestId('earnings-csv').getAttribute('href')).toBe(
      '/api/dealer/earnings.csv?from=2026-11-01&to=2026-12-31',
    );
  });

  it('refuses a backwards range without calling the API', async () => {
    const calls = stubApi({ 'GET /dealer/earnings': () => json(200, earnings) });
    renderWithApp(<EarningsPage />, {
      user: dealer,
      path: '/dealer/earnings?from=2026-12-31&to=2026-11-01',
    });
    expect(await screen.findByTestId('earnings-range-error')).toBeTruthy();
    expect(screen.getByTestId('earnings-csv').disabled).toBe(true);
    expect(calls).toHaveLength(0);
  });

  it('says so when nothing was earned', async () => {
    stubApi({
      'GET /dealer/earnings': () =>
        json(200, { ...earnings, total: 0, trips: 0, byVehicle: [], months: months([]) }),
    });
    renderWithApp(<EarningsPage />, { user: dealer, path: '/dealer/earnings' });
    expect(await screen.findByTestId('earnings-empty')).toBeTruthy();
  });
});

describe('BlackoutList (car form, Availability step)', () => {
  it('lists blocked dates, adds one and unblocks one', async () => {
    const user = userEvent.setup();
    let blocks = [
      { id: 'k1', vehicleId: 'c1', startDate: day(3), endDate: day(5), reason: 'Service' },
    ];
    const calls = stubApi({
      'GET /dealer/vehicles/c1/blocks': () => json(200, { items: blocks }),
      'POST /dealer/vehicles/c1/blocks': ({ init }) => {
        const block = { id: 'k2', vehicleId: 'c1', reason: null, ...JSON.parse(init.body) };
        blocks = [...blocks, block];
        return json(201, { block });
      },
      'DELETE /dealer/vehicles/c1/blocks/k1': () => {
        blocks = blocks.filter((b) => b.id !== 'k1');
        return new Response(null, { status: 204 });
      },
    });
    renderWithApp(<BlackoutList vehicleId="c1" />, { user: dealer });
    expect((await screen.findByTestId('blackout-k1')).textContent).toContain('3 days');

    fireEvent.change(screen.getByTestId('vehicle-blackout-form-start'), {
      target: { value: day(10) },
    });
    fireEvent.change(screen.getByTestId('vehicle-blackout-form-end'), {
      target: { value: day(11) },
    });
    await user.click(screen.getByTestId('vehicle-blackout-form-submit'));
    expect(await screen.findByTestId('blackout-k2')).toBeTruthy();
    expect(calls.find((c) => c.method === 'POST').body).toEqual({
      startDate: day(10),
      endDate: day(11),
    });

    await user.click(screen.getByTestId('blackout-k1-remove'));
    await waitFor(() => expect(screen.queryByTestId('blackout-k1')).toBeNull());
  });

  it('checks the range before sending it', async () => {
    const user = userEvent.setup();
    const calls = stubApi({ 'GET /dealer/vehicles/c1/blocks': () => json(200, { items: [] }) });
    renderWithApp(<BlackoutList vehicleId="c1" />, { user: dealer });
    await screen.findByTestId('vehicle-blackouts-empty');
    fireEvent.change(screen.getByTestId('vehicle-blackout-form-start'), {
      target: { value: day(-1) },
    });
    fireEvent.change(screen.getByTestId('vehicle-blackout-form-end'), {
      target: { value: day(1) },
    });
    await user.click(screen.getByTestId('vehicle-blackout-form-submit'));
    await waitFor(() =>
      expect(screen.getByTestId('vehicle-blackout-form-start').getAttribute('aria-invalid')).toBe(
        'true',
      ),
    );
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });
});

describe('earnings CSV columns', () => {
  it('match the documented header', () => {
    expect(EARNINGS_CSV_COLUMNS).toEqual([
      'Reference',
      'Return date',
      'Car',
      'Customer',
      'Days',
      'Payment',
      'Trip total (PKR)',
      'Extra km (PKR)',
      'Earnings (PKR)',
    ]);
  });
});
