import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderWithApp } from '../../test/render.jsx';
import { DealerPage } from '../dealers/DealerPage.jsx';
import { BookingReview } from './BookingReview.jsx';
import { DealerReviewsPage } from './DealerReviewsPage.jsx';
import { VehicleReviews } from './VehicleReviews.jsx';

const json = (status, body) => new Response(JSON.stringify(body), { status });
const customer = { id: 'u1', role: 'customer', fullName: 'Ayesha Malik', email: 'a@mail.test' };
const dealer = { id: 'u2', role: 'dealer', fullName: 'Imran Qureshi', email: 'i@mail.test' };

const NOW = new Date('2026-12-06T10:00:00.000Z');
const vehicle = { id: 'c1', make: 'Honda', model: 'Civic', variant: null, year: 2023 };

const review = (n, overrides = {}) => ({
  id: `r${n}`,
  bookingId: `b${n}`,
  rating: 4,
  cleanliness: 5,
  condition: 4,
  communication: 3,
  value: 4,
  comment: `Comment ${n}`,
  dealerReply: null,
  repliedAt: null,
  createdAt: '2026-12-01T09:00:00.000Z',
  reviewerName: 'Ayesha M.',
  vehicle,
  ...overrides,
});

const booking = (overrides = {}) => ({
  id: 'b1',
  status: 'completed',
  completedAt: '2026-12-01T12:00:00.000Z',
  review: null,
  ...overrides,
});

/**
 * Fake API: `routes` maps "METHOD path-prefix" to a response factory; every
 * request is recorded with its body.
 */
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

async function rate(user, field, score) {
  await user.click(screen.getByTestId(`review-${field}-${score}`));
}

async function rateAll(user) {
  await rate(user, 'rating', 4);
  await rate(user, 'cleanliness', 5);
  await rate(user, 'condition', 4);
  await rate(user, 'communication', 3);
  await rate(user, 'value', 4);
}

describe('BookingReview', () => {
  it('shows nothing before the trip is completed', () => {
    renderWithApp(
      <BookingReview
        booking={booking({ status: 'active', completedAt: null })}
        viewer="customer"
        now={NOW}
      />,
      { user: customer },
    );
    expect(screen.queryByTestId('booking-review')).toBeNull();
  });

  it('offers the form with the deadline while the window is open', () => {
    renderWithApp(<BookingReview booking={booking()} viewer="customer" now={NOW} />, {
      user: customer,
    });
    expect(screen.getByTestId('booking-review-deadline').textContent).toMatch('31 December 2026');
    expect(screen.getByTestId('review-form')).toBeTruthy();
  });

  it('says when reviews have closed', () => {
    renderWithApp(
      <BookingReview
        booking={booking({ completedAt: '2026-10-01T12:00:00.000Z' })}
        viewer="customer"
        now={NOW}
      />,
      { user: customer },
    );
    expect(screen.getByTestId('booking-review-closed').textContent).toMatch('31 October 2026');
    expect(screen.queryByTestId('review-form')).toBeNull();
  });

  it('shows the dealer nothing until there is a review, then the review and reply', () => {
    const { unmount } = renderWithApp(
      <BookingReview booking={booking()} viewer="dealer" now={NOW} />,
      { user: dealer },
    );
    expect(screen.queryByTestId('booking-review')).toBeNull();
    unmount();
    renderWithApp(
      <BookingReview
        booking={booking({ review: review(1, { dealerReply: 'Thanks!' }) })}
        viewer="dealer"
        now={NOW}
      />,
      { user: dealer },
    );
    expect(screen.getByTestId('review-r1-reply').textContent).toMatch('Thanks!');
  });

  it('asks for every score before sending', async () => {
    const calls = stubApi({});
    const user = userEvent.setup();
    renderWithApp(<BookingReview booking={booking()} viewer="customer" now={NOW} />, {
      user: customer,
    });
    await rate(user, 'rating', 5);
    await user.click(screen.getByTestId('review-submit'));
    expect(await screen.findByText('Enter cleanliness.')).toBeTruthy();
    expect(screen.getByRole('radio', { name: '5 out of 5', checked: true })).toBeTruthy();
    expect(calls).toEqual([]);
  });

  it('sends the scores and comment and thanks the customer', async () => {
    const calls = stubApi({ 'POST /bookings/b1/review': () => json(201, { review: review(1) }) });
    const user = userEvent.setup();
    renderWithApp(<BookingReview booking={booking()} viewer="customer" now={NOW} />, {
      user: customer,
    });
    await rateAll(user);
    await user.type(screen.getByTestId('review-comment'), 'Clean car, quick handover.');
    await user.click(screen.getByTestId('review-submit'));

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].body).toEqual({
      rating: 4,
      cleanliness: 5,
      condition: 4,
      communication: 3,
      value: 4,
      comment: 'Clean car, quick handover.',
    });
    expect(await screen.findByText('Thanks! Your review is published.')).toBeTruthy();
  });

  it('shows a 409 from the server as written', async () => {
    stubApi({
      'POST /bookings/b1/review': () =>
        json(409, {
          error: 'Reviews close 30 days after the trip ends.',
          code: 'REVIEW_WINDOW_CLOSED',
        }),
    });
    const user = userEvent.setup();
    renderWithApp(<BookingReview booking={booking()} viewer="customer" now={NOW} />, {
      user: customer,
    });
    await rateAll(user);
    await user.click(screen.getByTestId('review-submit'));
    expect((await screen.findByTestId('review-form-error')).textContent).toMatch(
      'Reviews close 30 days after the trip ends.',
    );
  });

  it('puts a 422 on the field it belongs to', async () => {
    stubApi({
      'POST /bookings/b1/review': () =>
        json(422, {
          error: 'Check the highlighted fields.',
          code: 'VALIDATION_ERROR',
          details: [{ path: 'comment', message: 'Comment must be at most 500 characters.' }],
        }),
    });
    const user = userEvent.setup();
    renderWithApp(<BookingReview booking={booking()} viewer="customer" now={NOW} />, {
      user: customer,
    });
    await rateAll(user);
    await user.click(screen.getByTestId('review-submit'));
    expect(await screen.findByText('Comment must be at most 500 characters.')).toBeTruthy();
  });
});

describe('VehicleReviews', () => {
  it('loads more reviews on request', async () => {
    const calls = stubApi({
      'GET /vehicles/c1/reviews': ({ path }) => {
        const page = Number(new URLSearchParams(path.split('?')[1]).get('page'));
        const items = page === 1 ? [1, 2, 3, 4, 5].map((n) => review(n)) : [review(6)];
        return json(200, { items, page, pageSize: 5, total: 6 });
      },
    });
    const user = userEvent.setup();
    renderWithApp(
      <VehicleReviews
        vehicle={{
          id: 'c1',
          avgRating: 4.5,
          reviewCount: 6,
          ratingBreakdown: { cleanliness: 5, condition: 4, communication: 4, value: 4.5 },
        }}
      />,
    );
    const list = await screen.findByTestId('car-reviews');
    expect(within(list).getAllByRole('listitem')).toHaveLength(5);
    await user.click(screen.getByTestId('car-reviews-more'));
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(6));
    expect(screen.queryByTestId('car-reviews-more')).toBeNull();
    expect(calls.map((c) => c.path)).toEqual([
      '/vehicles/c1/reviews?page=1&pageSize=5',
      '/vehicles/c1/reviews?page=2&pageSize=5',
    ]);
  });

  it('says when a car has no reviews and loads none', () => {
    const calls = stubApi({});
    renderWithApp(
      <VehicleReviews
        vehicle={{ id: 'c1', avgRating: null, reviewCount: 0, ratingBreakdown: null }}
      />,
    );
    expect(screen.getByTestId('car-rating-empty')).toBeTruthy();
    expect(screen.queryByTestId('car-reviews')).toBeNull();
    expect(calls).toEqual([]);
  });
});

const SUMMARY = {
  reviewCount: 2,
  avgRating: 4.5,
  breakdown: { cleanliness: 5, condition: 4, communication: 4, value: 4.5 },
  stars: { 5: 1, 4: 1, 3: 0, 2: 0, 1: 0 },
};

describe('DealerReviewsPage', () => {
  function stubDealer({
    items = [review(1), review(2, { dealerReply: 'Glad you liked it.' })],
    replyStatus = 200,
  } = {}) {
    return stubApi({
      'GET /dealer/vehicles': () =>
        json(200, { items: [{ ...vehicle, id: 'c1' }], page: 1, pageSize: 48, total: 1 }),
      'GET /dealer/reviews': () =>
        json(200, {
          items,
          page: 1,
          pageSize: 10,
          total: items.length,
          summary: items.length ? SUMMARY : null,
        }),
      'POST /reviews/': ({ init }) =>
        replyStatus === 200
          ? json(200, { review: review(1, { dealerReply: JSON.parse(init.body).reply }) })
          : json(422, {
              error: 'Check the highlighted fields.',
              code: 'VALIDATION_ERROR',
              details: [{ path: 'reply', message: 'Enter reply.' }],
            }),
    });
  }

  it('shows the summary, every review and the right reply control', async () => {
    stubDealer();
    renderWithApp(<DealerReviewsPage />, { user: dealer });
    expect(await screen.findByTestId('dealer-reviews-summary')).toBeTruthy();
    expect(screen.getByTestId('review-r1-reply-form')).toBeTruthy();
    expect(screen.getByTestId('review-r2-edit')).toBeTruthy();
    expect(screen.getByTestId('review-r1-booking').getAttribute('href')).toBe(
      '/dealer/bookings/b1',
    );
    expect(document.title).toMatch('Reviews');
  });

  it('posts a reply and tells the dealer', async () => {
    const calls = stubDealer();
    const user = userEvent.setup();
    renderWithApp(<DealerReviewsPage />, { user: dealer });
    await user.type(await screen.findByTestId('review-r1-reply-text'), 'Thank you, Ayesha!');
    await user.click(screen.getByTestId('review-r1-reply-send'));
    expect(await screen.findByText('Reply posted. The customer has been told.')).toBeTruthy();
    expect(calls.find((c) => c.method === 'POST')).toMatchObject({
      path: '/reviews/r1/reply',
      body: { reply: 'Thank you, Ayesha!' },
    });
  });

  it('refuses an empty reply without sending it', async () => {
    const calls = stubDealer();
    const user = userEvent.setup();
    renderWithApp(<DealerReviewsPage />, { user: dealer });
    await user.click(await screen.findByTestId('review-r1-reply-send'));
    expect(await screen.findByText('Enter reply.')).toBeTruthy();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('edits a posted reply', async () => {
    const calls = stubDealer();
    const user = userEvent.setup();
    renderWithApp(<DealerReviewsPage />, { user: dealer });
    await user.click(await screen.findByTestId('review-r2-edit'));
    const box = screen.getByTestId('review-r2-reply-text');
    expect(box.value).toBe('Glad you liked it.');
    await user.clear(box);
    await user.type(box, 'Glad you liked it. See you soon!');
    await user.click(screen.getByTestId('review-r2-reply-send'));
    expect(await screen.findByText('Reply updated.')).toBeTruthy();
    expect(calls.find((c) => c.method === 'POST').body.reply).toBe(
      'Glad you liked it. See you soon!',
    );
  });

  it('keeps the score filter in the URL and sends it', async () => {
    const calls = stubDealer();
    const user = userEvent.setup();
    const { router } = renderWithApp(
      [{ path: '/dealer/reviews', element: <DealerReviewsPage /> }],
      {
        path: '/dealer/reviews',
        user: dealer,
      },
    );
    await screen.findByTestId('dealer-reviews-list');
    await user.selectOptions(screen.getByTestId('dealer-reviews-rating'), '5');
    expect(router.state.location.search).toBe('?rating=5');
    await waitFor(() =>
      expect(calls.some((c) => c.path === '/dealer/reviews?rating=5&page=1&pageSize=10')).toBe(
        true,
      ),
    );
  });

  it('has an empty state for a dealer without reviews', async () => {
    stubDealer({ items: [] });
    renderWithApp(<DealerReviewsPage />, { user: dealer });
    expect((await screen.findByTestId('dealer-reviews-empty')).textContent).toMatch(
      'No reviews yet',
    );
    expect(screen.queryByTestId('dealer-reviews-summary')).toBeNull();
  });
});

describe('DealerPage', () => {
  const profile = {
    id: 'd1',
    businessName: 'Prestige Rentals',
    logoUrl: null,
    addressLine: '12 Main Boulevard',
    area: 'Gulberg',
    city: 'Lahore',
    phone: '+924235550101',
    openingHours: 'Daily 9:00-21:00',
    about: 'Family-run since 2009.',
    stats: {
      tripsCompleted: 42,
      responseRatePct: 96,
      avgResponseMinutes: 45,
      memberSince: '2025-01-10T00:00:00.000Z',
    },
  };
  const routes = [{ path: '/dealers/:id', element: <DealerPage /> }];

  it('shows the profile, trust numbers, cars and reviews', async () => {
    stubApi({
      'GET /dealerships/d1/vehicles': () => json(200, { items: [] }),
      'GET /dealerships/d1/reviews': () =>
        json(200, {
          items: [review(1)],
          page: 1,
          pageSize: 5,
          total: 1,
          summary: { ...SUMMARY, reviewCount: 1 },
        }),
      'GET /dealerships/d1': () => json(200, { dealership: profile }),
    });
    renderWithApp(routes, { path: '/dealers/d1' });
    expect((await screen.findByTestId('dealer-name')).textContent).toBe('Prestige Rentals');
    expect(screen.getByTestId('trust-facts').textContent).toMatch('96%');
    expect(screen.getByTestId('trust-facts').textContent).toMatch('45 min');
    expect(await screen.findByTestId('dealer-cars-empty')).toBeTruthy();
    expect(await screen.findByTestId('review-r1-car')).toBeTruthy();
    await waitFor(() => expect(document.title).toMatch('Prestige Rentals'));
  });

  it('shows the not-found page for an unknown dealership', async () => {
    stubApi({});
    renderWithApp(routes, { path: '/dealers/d9' });
    expect(await screen.findByRole('heading', { level: 1 })).toBeTruthy();
    expect(screen.queryByTestId('dealer-page')).toBeNull();
  });
});
