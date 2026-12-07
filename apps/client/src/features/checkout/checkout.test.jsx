import { addDaysToDate, quote, todayInKarachi } from '@autolink/shared';
import { act, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../../lib/api.js';
import { routes } from '../../router.jsx';
import { renderWithApp } from '../../test/render.jsx';
import { paymentSentence } from './paymentText.js';
import { useIdempotencyKey } from './useCheckout.js';

const json = (status, body) => new Response(JSON.stringify(body), { status });

const today = todayInKarachi();
const FROM = addDaysToDate(today, 5);
const TO = addDaysToDate(today, 7);
const CUSTOMER = { id: 'u1', role: 'customer', fullName: 'Ayesha Malik' };
const DEALERSHIP = { id: 'd1', businessName: 'Prestige Rentals', area: 'Gulberg', city: 'Lahore' };

const VEHICLE = {
  id: 'v1',
  make: 'Honda',
  model: 'Civic',
  year: 2023,
  city: 'Lahore',
  pickupArea: 'Gulberg',
  pricePerDay: 16000,
  driverOption: 'self',
  driverFeePerDay: null,
  weeklyDiscountPct: 0,
  monthlyDiscountPct: 0,
  depositAmount: 65000,
  kmPerDay: 150,
  extraKmFee: 15,
  instantBook: true,
  images: [],
  dealership: DEALERSHIP,
};
const QUOTE = quote({ vehicle: VEHICLE, from: FROM, to: TO });

const BOOKING = {
  id: 'b1',
  reference: 'AL-7K3Q9P',
  status: 'confirmed',
  startDate: FROM,
  endDate: TO,
  paymentMethod: 'card',
  price: QUOTE,
  createdAt: `${today}T09:00:00.000Z`,
  vehicle: { ...VEHICLE, coverUrls: null },
  dealership: {
    ...DEALERSHIP,
    addressLine: '45-C Main Boulevard, Gulberg',
    phone: '+924200000000',
  },
  customer: { id: 'u1', fullName: 'Ayesha Malik', email: 'ayesha@mail.test' },
  payment: {
    method: 'card',
    status: 'paid',
    amount: QUOTE.total,
    cardLast4: '4242',
    reference: 'PAY-ABCDEFGHJK',
  },
};

const CHECKOUT_PATH = `/book/v1?from=${FROM}&to=${TO}&driver=self`;

/**
 * A fake API. `bookingAnswers` are used in order for POST /bookings; every
 * booking request is recorded with its headers and body.
 */
function stubApi({
  bookingAnswers = [() => json(201, { booking: BOOKING })],
  available = true,
} = {}) {
  const bookingRequests = [];
  let answer = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const path = String(url);
      if (path.endsWith('/vehicles/v1')) return json(200, { vehicle: VEHICLE });
      if (path.endsWith('/quotes')) return json(200, { quote: QUOTE, available });
      if (path.endsWith('/bookings') && init.method === 'POST') {
        bookingRequests.push({ headers: init.headers, body: JSON.parse(init.body) });
        const respond = bookingAnswers[Math.min(answer, bookingAnswers.length - 1)];
        answer += 1;
        return respond();
      }
      if (path.endsWith('/bookings/b1')) return json(200, { booking: { ...BOOKING, events: [] } });
      if (path.endsWith('/bookings/b1/receipt')) return json(200, { receipt: BOOKING });
      return json(404, { error: 'Not found.', code: 'NOT_FOUND' });
    }),
  );
  return bookingRequests;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

async function goToPayment() {
  await userEvent.click(await screen.findByTestId('checkout-continue'));
  return screen.findByTestId('pay-form');
}

async function fillCard(number = '4242 4242 4242 4242') {
  await userEvent.type(screen.getByTestId('pay-card-number'), number);
  await userEvent.type(screen.getByTestId('pay-card-expiry'), '12/30');
  await userEvent.type(screen.getByTestId('pay-card-cvc'), '123');
  await userEvent.type(screen.getByTestId('pay-card-name'), 'Ayesha Malik');
}

describe('checkout', () => {
  it('moves focus to the payment step after Continue, and back to the trip on Back', async () => {
    stubApi();
    renderWithApp(routes, { path: CHECKOUT_PATH, user: CUSTOMER });
    await goToPayment();
    expect(document.activeElement).toBe(screen.getByTestId('checkout-step'));
    await userEvent.click(screen.getByTestId('pay-back'));
    expect(document.activeElement).toBe(screen.getByTestId('checkout-step'));
  });

  it('sends guests to log in and back to this checkout', async () => {
    stubApi();
    const { router } = renderWithApp(routes, { path: CHECKOUT_PATH, user: null });
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(new URLSearchParams(router.state.location.search).get('next')).toBe(CHECKOUT_PATH);
  });

  it('books with a card: checks the card, sends a key, shows the confirmation', async () => {
    const requests = stubApi();
    const { router } = renderWithApp(routes, { path: CHECKOUT_PATH, user: CUSTOMER });

    expect((await screen.findByTestId('checkout-summary-price-total')).textContent).toContain(
      'Rs 48,000',
    );
    await goToPayment();
    await fillCard('4242 4242 4242 4241');
    await userEvent.click(screen.getByTestId('pay-submit'));
    expect(await screen.findByText('Check the card number.')).toBeTruthy();
    expect(requests).toHaveLength(0);

    await userEvent.clear(screen.getByTestId('pay-card-number'));
    await userEvent.type(screen.getByTestId('pay-card-number'), '4242 4242 4242 4242');
    await userEvent.click(screen.getByTestId('pay-submit'));

    await waitFor(() => expect(router.state.location.pathname).toBe('/bookings/b1/confirmation'));
    expect(requests).toHaveLength(1);
    expect(requests[0].headers['Idempotency-Key']).toMatch(/^[0-9a-f-]{36}$/);
    expect(requests[0].body).toMatchObject({
      vehicleId: 'v1',
      from: FROM,
      to: TO,
      withDriver: false,
      paymentMethod: 'card',
      card: { number: '4242424242424242', expiry: '12/30' },
    });
    expect((await screen.findByTestId('confirmation-reference')).textContent).toBe('AL-7K3Q9P');
    expect(screen.getByTestId('confirmation-payment').textContent).toBe(
      'Rs 48,000 charged to your card ending 4242.',
    );
  });

  it('pays cash without card fields', async () => {
    const requests = stubApi();
    renderWithApp(routes, { path: CHECKOUT_PATH, user: CUSTOMER });
    await goToPayment();
    await userEvent.click(screen.getByTestId('pay-method-cash'));
    expect(screen.queryByTestId('pay-card-number')).toBeNull();
    expect(screen.getByTestId('pay-note').textContent).toBe(
      'Pay Rs 48,000 in cash when you pick up the car.',
    );
    await userEvent.click(screen.getByTestId('pay-submit'));
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0].body).toEqual({
      vehicleId: 'v1',
      from: FROM,
      to: TO,
      withDriver: false,
      paymentMethod: 'cash',
    });
  });

  it('retries a failed network attempt with the same key', async () => {
    const requests = stubApi({
      bookingAnswers: [
        () => Promise.reject(new TypeError('Failed to fetch')),
        () => json(201, { booking: BOOKING }),
      ],
    });
    const { router } = renderWithApp(routes, { path: CHECKOUT_PATH, user: CUSTOMER });
    await goToPayment();
    await userEvent.click(screen.getByTestId('pay-method-cash'));
    await userEvent.click(screen.getByTestId('pay-submit'));
    expect((await screen.findByTestId('pay-error')).textContent).toContain('could not reach');

    await userEvent.click(screen.getByTestId('pay-submit'));
    await waitFor(() => expect(router.state.location.pathname).toBe('/bookings/b1/confirmation'));
    expect(requests).toHaveLength(2);
    expect(requests[1].headers['Idempotency-Key']).toBe(requests[0].headers['Idempotency-Key']);
  });

  it('shows a 409 as written, offers other dates and refreshes availability', async () => {
    const message = 'Those dates were just booked. Please choose different dates.';
    const requests = stubApi({
      bookingAnswers: [() => json(409, { error: message, code: 'BOOKING_OVERLAP' })],
    });
    renderWithApp(routes, { path: CHECKOUT_PATH, user: CUSTOMER });
    await goToPayment();
    await userEvent.click(screen.getByTestId('pay-method-cash'));
    const quoteCalls = () => fetch.mock.calls.filter(([url]) => String(url).endsWith('/quotes'));
    const before = quoteCalls().length;

    await userEvent.click(screen.getByTestId('pay-submit'));
    expect((await screen.findByTestId('pay-error')).textContent).toBe(message);
    expect(screen.getByTestId('pay-change-dates').getAttribute('href')).toBe(
      `/cars/v1?from=${FROM}&to=${TO}&driver=self`,
    );
    await waitFor(() => expect(quoteCalls().length).toBeGreaterThan(before));

    await userEvent.click(screen.getByTestId('pay-submit'));
    await waitFor(() => expect(requests).toHaveLength(2));
    expect(requests[1].headers['Idempotency-Key']).not.toBe(requests[0].headers['Idempotency-Key']);
  });

  it('blocks payment when the dates are no longer free', async () => {
    stubApi({ available: false });
    renderWithApp(routes, { path: CHECKOUT_PATH, user: CUSTOMER });
    expect(await screen.findByTestId('checkout-unavailable')).toBeTruthy();
    expect(screen.getByTestId('checkout-continue').disabled).toBe(true);
  });

  it('asks for dates when the link has none', async () => {
    stubApi();
    renderWithApp(routes, { path: '/book/v1', user: CUSTOMER });
    expect(await screen.findByTestId('checkout-no-trip')).toBeTruthy();
  });
});

describe('receipt', () => {
  it('shows the breakdown, payment and a print button', async () => {
    stubApi();
    const print = vi.fn();
    vi.stubGlobal('print', print);
    renderWithApp(routes, { path: '/bookings/b1/receipt', user: CUSTOMER });

    expect((await screen.findByTestId('receipt-reference')).textContent).toBe('AL-7K3Q9P');
    expect(screen.getByTestId('receipt-price-total').textContent).toContain('Rs 48,000');
    expect(screen.getByTestId('receipt-payment').textContent).toContain('Card ending 4242');
    expect(screen.getByTestId('receipt-payment-status').textContent).toBe('Paid');
    await userEvent.click(screen.getByTestId('receipt-print'));
    expect(print).toHaveBeenCalledOnce();
  });
});

describe('useIdempotencyKey', () => {
  it('keeps the key until the API gives a definite answer', () => {
    const { result } = renderHook(() => useIdempotencyKey());
    const first = result.current.current();
    act(() => result.current.settle(new ApiError(0, 'NETWORK_ERROR', 'offline')));
    expect(result.current.current()).toBe(first);
    act(() => result.current.settle(new ApiError(503, 'SERVICE_UNAVAILABLE', 'busy')));
    expect(result.current.current()).toBe(first);
    act(() => result.current.settle(new ApiError(409, 'BOOKING_OVERLAP', 'taken')));
    const second = result.current.current();
    expect(second).not.toBe(first);
    act(() => result.current.settle(null));
    expect(result.current.current()).not.toBe(second);
  });
});

describe('paymentSentence', () => {
  const base = { amount: 48000, cardLast4: '4242' };
  it.each([
    [
      'card',
      'authorised',
      'Rs 48,000 is held on your card ending 4242 and charged only if the dealership accepts.',
    ],
    ['card', 'paid', 'Rs 48,000 charged to your card ending 4242.'],
    ['card', 'refunded', 'Rs 48,000 refunded to your card ending 4242.'],
    ['cash', 'due_at_pickup', 'Pay Rs 48,000 in cash when you pick up the car.'],
    ['cash', 'paid', 'Rs 48,000 paid in cash.'],
    ['cash', 'void', 'Nothing to pay: the trip did not go ahead.'],
  ])('%s %s', (method, status, sentence) => {
    expect(paymentSentence({ ...base, method, status })).toBe(sentence);
  });
});
