import { ACTORS } from '@autolink/shared';

import { BookingDetail } from './BookingDetail.jsx';

/** /bookings/:id for the customer who made it. */
export function BookingPage() {
  return <BookingDetail viewer={ACTORS.CUSTOMER} backTo="/bookings" backLabel="My bookings" />;
}

/** /dealer/bookings/:id for the dealership that owns the car. */
export function DealerBookingPage() {
  return <BookingDetail viewer={ACTORS.DEALER} backTo="/dealer/bookings" backLabel="Bookings" />;
}
