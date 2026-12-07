import { describe, expect, it } from 'vitest';

import {
  bookingNotification,
  expiringNotification,
  reviewNotification,
  reviewReplyNotification,
  vehicleRemovedNotification,
} from '../src/notifications.js';

const CTX = {
  bookingId: 'b1',
  car: '2023 Honda Civic',
  dealer: 'Prestige Rentals',
  customerName: 'Ayesha Malik',
  startDate: '2026-12-20',
  endDate: '2026-12-22',
};
const DEALER_LINK = '/dealer/bookings/b1';
const CUSTOMER_LINK = '/bookings/b1';

describe('bookingNotification', () => {
  it.each([
    [
      null,
      'pending',
      'customer',
      'dealer',
      'booking.requested',
      'New booking request',
      '/dealer/requests',
    ],
    [
      null,
      'confirmed',
      'customer',
      'dealer',
      'booking.confirmed',
      'New instant booking',
      DEALER_LINK,
    ],
    [
      'pending',
      'confirmed',
      'dealer',
      'customer',
      'booking.confirmed',
      'Booking confirmed',
      CUSTOMER_LINK,
    ],
    [
      'pending',
      'declined',
      'dealer',
      'customer',
      'booking.declined',
      'Request declined',
      CUSTOMER_LINK,
    ],
    [
      'pending',
      'expired',
      'system',
      'customer',
      'booking.expired',
      'Request expired',
      CUSTOMER_LINK,
    ],
    ['confirmed', 'active', 'dealer', 'customer', 'booking.started', 'Trip started', CUSTOMER_LINK],
    [
      'active',
      'completed',
      'dealer',
      'customer',
      'booking.completed',
      'Trip completed',
      CUSTOMER_LINK,
    ],
    [
      'pending',
      'cancelled',
      'customer',
      'dealer',
      'booking.cancelled',
      'Booking cancelled',
      DEALER_LINK,
    ],
    [
      'confirmed',
      'cancelled',
      'customer',
      'dealer',
      'booking.cancelled',
      'Booking cancelled',
      DEALER_LINK,
    ],
    [
      'confirmed',
      'cancelled',
      'dealer',
      'customer',
      'booking.cancelled',
      'Booking cancelled by the dealer',
      CUSTOMER_LINK,
    ],
  ])('%s → %s by %s tells the %s', (from, to, actorRole, recipient, type, title, link) => {
    expect(bookingNotification({ from, to, actorRole }, CTX)).toMatchObject({
      recipient,
      type,
      title,
      link,
    });
  });

  it('writes plain sentences with names, car and dates', () => {
    expect(
      bookingNotification({ from: null, to: 'pending', actorRole: 'customer' }, CTX).body,
    ).toBe('Ayesha Malik requested the 2023 Honda Civic for 20 to 22 Dec.');
    expect(
      bookingNotification({ from: 'confirmed', to: 'active', actorRole: 'dealer' }, CTX).body,
    ).toBe('Enjoy the 2023 Honda Civic. Return it by Tue, 22 Dec.');
  });

  it('tells nobody about a move it has no message for', () => {
    expect(
      bookingNotification({ from: 'pending', to: 'pending', actorRole: 'dealer' }, CTX),
    ).toBeNull();
  });
});

describe('other notifications', () => {
  it('warns the dealer before a request expires', () => {
    expect(expiringNotification(CTX, 2)).toEqual({
      recipient: 'dealer',
      type: 'booking.expiring',
      title: 'Request expiring soon',
      body: "Ayesha Malik's request for the 2023 Honda Civic expires in 2 hours. Accept or decline it now.",
      link: '/dealer/requests',
    });
  });

  it('covers reviews and replies', () => {
    expect(
      reviewNotification({ customerName: 'Ayesha Malik', car: CTX.car, rating: 4 }),
    ).toMatchObject({
      recipient: 'dealer',
      type: 'review.created',
      body: 'Ayesha Malik rated the 2023 Honda Civic 4 out of 5.',
      link: '/dealer/reviews',
    });
    expect(
      reviewReplyNotification({ bookingId: 'b1', dealer: CTX.dealer, car: CTX.car }),
    ).toMatchObject({
      recipient: 'customer',
      type: 'review.replied',
      link: CUSTOMER_LINK,
    });
  });

  it('tells the customer when the system cancels because the car was removed', () => {
    for (const from of ['pending', 'confirmed']) {
      expect(bookingNotification({ from, to: 'cancelled', actorRole: 'system' }, CTX)).toEqual({
        recipient: 'customer',
        type: 'booking.cancelled',
        title: 'Booking cancelled',
        body: 'The 2023 Honda Civic is no longer listed on AutoLink, so your booking for 20 to 22 Dec was cancelled. Any card payment is refunded.',
        link: CUSTOMER_LINK,
      });
    }
  });

  it.each([
    [0, 'No bookings were affected.'],
    [1, '1 open booking was cancelled and the customer told.'],
    [3, '3 open bookings were cancelled and the customers told.'],
  ])('tells the dealer a listing was removed (%i bookings cancelled)', (count, tail) => {
    expect(vehicleRemovedNotification({ car: CTX.car, cancelledCount: count })).toEqual({
      recipient: 'dealer',
      type: 'vehicle.removed',
      title: 'Listing removed',
      body: `AutoLink removed your 2023 Honda Civic listing. ${tail}`,
      link: '/dealer/fleet',
    });
  });
});
