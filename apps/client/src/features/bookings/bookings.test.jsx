import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { StatusTimeline } from '../../components/ui/index.js';
import { renderWithApp } from '../../test/render.jsx';
import { bookingActions } from './bookingActions.js';
import { BookingActions } from './BookingActions.jsx';
import { DealerBookingsPage } from './DealerBookingsPage.jsx';
import { MyBookingsPage } from './MyBookingsPage.jsx';
import { RequestsPage } from './RequestsPage.jsx';

const json = (status, body) => new Response(JSON.stringify(body), { status });

// 10:00 in Karachi on 10 Dec 2026.
const NOW = new Date('2026-12-10T05:00:00.000Z');
const hoursAgo = (hours) => new Date(NOW.getTime() - hours * 3_600_000).toISOString();
const hoursAhead = (hours) => new Date(NOW.getTime() + hours * 3_600_000).toISOString();

const BOOKING = {
  id: 'b1',
  reference: 'AL-7K3Q9P',
  status: 'confirmed',
  startDate: '2026-12-20',
  endDate: '2026-12-22',
  createdAt: hoursAgo(30),
  paymentMethod: 'card',
  startOdometer: null,
  price: { days: 3, kmPerDay: 150, kmIncluded: 450, extraKmFee: 15 },
  vehicle: { id: 'v1', make: 'Honda', model: 'Civic', year: 2023 },
};

const ITEM = {
  ...BOOKING,
  days: 3,
  withDriver: false,
  total: 48000,
  vehicle: { ...BOOKING.vehicle, coverUrls: null },
  dealership: { id: 'd1', businessName: 'Prestige Rentals' },
  customer: { fullName: 'Ayesha Malik', phone: '+923001234501' },
};

/** A fake API: GET answers by path prefix; POST /status answers in order and is recorded. */
function stubApi({ gets = {}, statusAnswers = [] } = {}) {
  const posts = [];
  const gotten = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const path = String(url).replace('/api', '');
      if (init.method === 'POST') {
        posts.push({ path, body: JSON.parse(init.body) });
        const answer = statusAnswers[posts.length - 1] ?? statusAnswers.at(-1);
        return answer ? answer() : json(500, { error: 'No answer.' });
      }
      gotten.push(path);
      const key = Object.keys(gets).find((prefix) => path.startsWith(prefix));
      return key ? json(200, gets[key]) : json(404, { error: 'Not found.', code: 'NOT_FOUND' });
    }),
  );
  return { posts, gotten };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('bookingActions', () => {
  const pending = { ...BOOKING, status: 'pending', createdAt: hoursAgo(2) };

  it('gives the dealer accept and decline while the request is open', () => {
    const actions = bookingActions(pending, 'dealer', NOW);
    expect(actions.map((a) => [a.to, a.label, a.blockedReason])).toEqual([
      ['confirmed', 'Accept', null],
      ['declined', 'Decline', null],
    ]);
    expect(actions.find((a) => a.to === 'declined')).toMatchObject({ needsReason: true });
    expect(actions.find((a) => a.to === 'confirmed').confirm).toBe(false);
  });

  it('blocks both after 24 hours', () => {
    const expired = { ...pending, createdAt: hoursAgo(24) };
    const reasons = bookingActions(expired, 'dealer', NOW).map((a) => a.blockedReason);
    expect(reasons).toEqual(['This request has expired.', 'This request has expired.']);
  });

  it('lets the customer cancel a request, labelled as a request', () => {
    expect(bookingActions(pending, 'customer', NOW)).toMatchObject([
      { to: 'cancelled', label: 'Cancel request', needsReason: false, blockedReason: null },
    ]);
  });

  it('closes free cancellation 24 hours before pickup day (Karachi midnight)', () => {
    const booking = { ...BOOKING, startDate: '2026-12-12' };
    // Deadline: 00:00 PKT on 11 Dec = 19:00 UTC on 10 Dec.
    const justBefore = new Date('2026-12-10T18:59:59.999Z');
    const atDeadline = new Date('2026-12-10T19:00:00.000Z');
    expect(bookingActions(booking, 'customer', justBefore)[0].blockedReason).toBeNull();
    expect(bookingActions(booking, 'customer', atDeadline)[0].blockedReason).toMatch(
      /^Free cancellation ended on .*Contact the dealership/,
    );
  });

  it('blocks pickup before the start date and asks for the odometer', () => {
    const early = bookingActions(BOOKING, 'dealer', NOW).find((a) => a.to === 'active');
    expect(early).toMatchObject({ needsOdometer: true, label: 'Mark picked up' });
    expect(early.blockedReason).toMatch(/^You can mark it picked up from/);
    const onTheDay = bookingActions({ ...BOOKING, startDate: '2026-12-10' }, 'dealer', NOW);
    expect(onTheDay.find((a) => a.to === 'active').blockedReason).toBeNull();
  });

  it('offers nothing once a booking has ended', () => {
    for (const status of ['completed', 'declined', 'cancelled', 'expired']) {
      expect(bookingActions({ ...BOOKING, status }, 'dealer', NOW)).toEqual([]);
      expect(bookingActions({ ...BOOKING, status }, 'customer', NOW)).toEqual([]);
    }
  });
});

describe('StatusTimeline', () => {
  it('names each step and who took it, from the viewer’s side', () => {
    const events = [
      {
        fromStatus: null,
        toStatus: 'pending',
        actorRole: 'customer',
        note: null,
        createdAt: hoursAgo(30),
      },
      {
        fromStatus: 'pending',
        toStatus: 'declined',
        actorRole: 'dealer',
        note: 'In service.',
        createdAt: hoursAgo(1),
      },
    ];
    renderWithApp(<StatusTimeline events={events} viewer="customer" />);
    expect(screen.getByTestId('timeline-event-0').textContent).toContain('Request sent by you');
    const declined = screen.getByTestId('timeline-event-1').textContent;
    expect(declined).toContain('Declined by the dealership');
    expect(declined).toContain('“In service.”');
  });

  it('explains an expiry by the system', () => {
    const events = [
      {
        fromStatus: 'pending',
        toStatus: 'expired',
        actorRole: 'system',
        note: null,
        createdAt: hoursAgo(1),
      },
    ];
    renderWithApp(<StatusTimeline events={events} viewer="dealer" />);
    const text = screen.getByTestId('timeline-event-0').textContent;
    expect(text).toContain('Expired automatically');
    expect(text).toContain('No answer within 24 hours.');
  });
});

describe('BookingActions', () => {
  it('disables a late customer cancel and says why', async () => {
    stubApi();
    renderWithApp(
      <BookingActions booking={{ ...BOOKING, startDate: '2026-12-11' }} actor="customer" />,
    );
    const button = await screen.findByTestId('booking-actions-cancelled');
    expect(button.disabled).toBe(true);
    const why = screen.getByTestId('booking-actions-why-0');
    expect(button.getAttribute('aria-describedby')).toBe(why.id);
    expect(why.textContent).toMatch(/^Free cancellation ended/);
  });

  it('accepts straight away and confirms with a toast', async () => {
    const pending = { ...BOOKING, status: 'pending', createdAt: hoursAgo(1) };
    const { posts } = stubApi({
      statusAnswers: [() => json(200, { booking: { ...pending, status: 'confirmed' } })],
    });
    renderWithApp(<BookingActions booking={pending} actor="dealer" />);
    await userEvent.click(screen.getByTestId('booking-actions-confirmed'));
    expect(await screen.findByText('Request accepted.')).toBeTruthy();
    expect(posts).toEqual([{ path: '/bookings/b1/status', body: { to: 'confirmed' } }]);
  });

  it('needs a reason to decline, then sends it', async () => {
    const pending = { ...BOOKING, status: 'pending', createdAt: hoursAgo(1) };
    const { posts } = stubApi({
      statusAnswers: [() => json(200, { booking: { ...pending, status: 'declined' } })],
    });
    renderWithApp(<BookingActions booking={pending} actor="dealer" />);
    await userEvent.click(screen.getByTestId('booking-actions-declined'));
    await userEvent.click(screen.getByTestId('status-dialog-submit'));
    expect(await screen.findByText('A reason must be at least 5 characters.')).toBeTruthy();
    expect(posts).toHaveLength(0);

    await userEvent.type(screen.getByTestId('status-reason'), 'Booked for servicing.');
    await userEvent.click(screen.getByTestId('status-dialog-submit'));
    expect(await screen.findByText('Request declined.')).toBeTruthy();
    expect(posts[0].body).toEqual({ to: 'declined', reason: 'Booked for servicing.' });
    expect(screen.queryByTestId('status-dialog')).toBeNull();
  });

  it('previews the extra-km charge and shows the API’s odometer error on the field', async () => {
    const active = { ...BOOKING, status: 'active', startDate: '2026-12-08', startOdometer: 1000 };
    stubApi({
      statusAnswers: [
        () =>
          json(422, {
            error: 'Please check the highlighted fields.',
            code: 'VALIDATION_ERROR',
            details: [{ path: 'odometer', message: 'Check this reading against the car.' }],
          }),
      ],
    });
    renderWithApp(<BookingActions booking={active} actor="dealer" />);
    await userEvent.click(screen.getByTestId('booking-actions-completed'));
    const odometer = screen.getByTestId('status-odometer');

    await userEvent.type(odometer, '1450');
    expect(screen.getByTestId('status-extra-km').textContent).toContain('No extra-km charge');
    await userEvent.clear(odometer);
    await userEvent.type(odometer, '1600');
    // 600 km driven, 450 included: 150 × Rs 15.
    expect(screen.getByTestId('status-extra-km').textContent).toContain('Extra-km charge Rs 2,250');

    await userEvent.click(screen.getByTestId('status-dialog-submit'));
    expect(await screen.findByText('Check this reading against the car.')).toBeTruthy();
    expect(screen.getByTestId('status-dialog')).toBeTruthy();
  });

  it('shows a 409 above the form as the API wrote it', async () => {
    stubApi({
      statusAnswers: [
        () =>
          json(409, {
            error: 'This action is not available for this booking any more.',
            code: 'INVALID_TRANSITION',
          }),
      ],
    });
    renderWithApp(<BookingActions booking={BOOKING} actor="customer" />);
    await userEvent.click(screen.getByTestId('booking-actions-cancelled'));
    await userEvent.click(screen.getByTestId('status-dialog-submit'));
    expect((await screen.findByTestId('status-dialog-error')).textContent).toContain(
      'This action is not available for this booking any more.',
    );
  });
});

describe('RequestsPage', () => {
  it('counts down to each request’s expiry and blocks expired ones', async () => {
    stubApi({
      gets: {
        '/dealer/requests': {
          items: [
            {
              ...ITEM,
              id: 'r1',
              status: 'pending',
              createdAt: hoursAgo(24),
              expiresAt: NOW.toISOString(),
            },
            {
              ...ITEM,
              id: 'r2',
              status: 'pending',
              createdAt: hoursAgo(18.8),
              expiresAt: hoursAhead(5.2),
            },
          ],
        },
      },
    });
    renderWithApp(<RequestsPage />);
    expect((await screen.findByTestId('request-r2-time-left')).textContent).toBe('5 h 12 min left');
    expect(screen.getByTestId('request-r1-time-left').textContent).toBe('Expired');
    const expired = within(screen.getByTestId('request-r1'));
    expect(expired.getByTestId('request-r1-actions-confirmed').disabled).toBe(true);
    expect(expired.getAllByText('This request has expired.')).toHaveLength(1);
  });

  it('shows an empty state when nothing is waiting', async () => {
    stubApi({ gets: { '/dealer/requests': { items: [] } } });
    renderWithApp(<RequestsPage />);
    expect(await screen.findByTestId('requests-empty')).toBeTruthy();
  });
});

describe('MyBookingsPage', () => {
  it('lists the tab’s bookings and keeps the tab in the URL', async () => {
    const { gotten } = stubApi({
      gets: {
        '/bookings?tab=upcoming': { items: [ITEM], page: 1, pageSize: 12, total: 1 },
        '/bookings?tab=cancelled': { items: [], page: 1, pageSize: 12, total: 0 },
      },
    });
    const { router } = renderWithApp(<MyBookingsPage />, { path: '/bookings' });
    expect((await screen.findByTestId('booking-card-b1')).getAttribute('href')).toBe(
      '/bookings/b1',
    );

    await userEvent.click(screen.getByTestId('my-bookings-tab-cancelled'));
    expect(await screen.findByTestId('my-bookings-empty')).toBeTruthy();
    expect(router.state.location.search).toBe('?tab=cancelled');
    expect(gotten.at(-1)).toBe('/bookings?tab=cancelled&page=1');
  });
});

describe('DealerBookingsPage', () => {
  it('shows bookings in a table and filters by status through the URL', async () => {
    const { gotten } = stubApi({
      gets: {
        '/dealer/vehicles': { items: [], total: 0 },
        '/dealer/bookings': { items: [ITEM], page: 1, pageSize: 20, total: 1 },
      },
    });
    const { router } = renderWithApp(<DealerBookingsPage />, { path: '/dealer/bookings' });
    const table = await screen.findByTestId('dealer-bookings-table');
    expect(within(table).getByText('AL-7K3Q9P')).toBeTruthy();
    expect(within(table).getByText('Rs 48,000')).toBeTruthy();

    await userEvent.selectOptions(screen.getByTestId('dealer-bookings-status'), 'active');
    await waitFor(() => expect(router.state.location.search).toBe('?status=active'));
    await waitFor(() =>
      expect(gotten.at(-1)).toBe('/dealer/bookings?status=active&page=1&pageSize=20'),
    );
  });

  it('reports an end date before the start date instead of sending it', async () => {
    const { gotten } = stubApi({
      gets: {
        '/dealer/vehicles': { items: [], total: 0 },
        '/dealer/bookings': { items: [], page: 1, pageSize: 20, total: 0 },
      },
    });
    renderWithApp(<DealerBookingsPage />, {
      path: '/dealer/bookings?from=2026-12-20&to=2026-12-10',
    });
    expect(await screen.findByText('Pick a date on or after the first one.')).toBeTruthy();
    expect(gotten.filter((p) => p.startsWith('/dealer/bookings'))).toEqual([
      '/dealer/bookings?page=1&pageSize=20',
    ]);
  });
});
