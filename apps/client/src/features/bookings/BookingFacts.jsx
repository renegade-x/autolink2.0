import {
  ACTORS,
  BOOKING_STATUSES as S,
  formatPKR,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
} from '@autolink/shared';

import { paymentSentence } from '../checkout/paymentText.js';

const km = (value) => `${value.toLocaleString('en-PK')} km`;

/** @param {{ title: string, testId: string, children: import('react').ReactNode }} props */
function Fact({ title, testId, children }) {
  return (
    <section className="flex flex-col gap-1 text-sm" data-testid={testId}>
      <h2 className="eyebrow">{title}</h2>
      {children}
    </section>
  );
}

/** The other side's contact: the dealership for a customer, the customer for a dealer. */
function Contact({ booking, viewer }) {
  if (viewer === ACTORS.DEALER) {
    const { fullName, phone, email } = booking.customer;
    return (
      <Fact title="Customer" testId="booking-contact">
        <p className="font-semibold">{fullName}</p>
        {phone && (
          <a
            className="font-semibold text-accent-fg tabular underline-offset-4 hover:underline"
            href={`tel:${phone}`}
            data-testid="booking-contact-phone"
          >
            {phone}
          </a>
        )}
        <a
          className="font-semibold text-accent-fg underline-offset-4 hover:underline"
          href={`mailto:${email}`}
          data-testid="booking-contact-email"
        >
          {email}
        </a>
      </Fact>
    );
  }
  const { businessName, addressLine, city, phone } = booking.dealership;
  return (
    <Fact title="Dealership" testId="booking-contact">
      <p className="font-semibold">{businessName}</p>
      <p className="text-fg-muted">{[addressLine, city].filter(Boolean).join(', ')}</p>
      {phone && (
        <a
          className="font-semibold text-accent-fg tabular underline-offset-4 hover:underline"
          href={`tel:${phone}`}
          data-testid="booking-contact-phone"
        >
          {phone}
        </a>
      )}
    </Fact>
  );
}

function Payment({ booking, viewer }) {
  const { payment } = booking;
  if (!payment) return null;
  return (
    <Fact title="Payment" testId="booking-payment">
      {viewer === ACTORS.CUSTOMER ? (
        <p>{paymentSentence(payment)}</p>
      ) : (
        <p>
          {formatPKR(payment.amount)} by {PAYMENT_METHOD_LABELS[payment.method].toLowerCase()}:{' '}
          {PAYMENT_STATUS_LABELS[payment.status].toLowerCase()}
        </p>
      )}
    </Fact>
  );
}

function Odometer({ booking }) {
  if (booking.startOdometer === null) return null;
  const { kmIncluded, extraKmFee } = booking.price;
  return (
    <Fact title="Odometer" testId="booking-odometer">
      <p>At pickup: {km(booking.startOdometer)}</p>
      {booking.endOdometer !== null && (
        <>
          <p>At return: {km(booking.endOdometer)}</p>
          <p className="text-fg-muted">
            {km(booking.endOdometer - booking.startOdometer)} driven, {km(kmIncluded)} included
          </p>
          <p className="font-semibold" data-testid="booking-extra-km">
            {booking.extraKmCharge > 0
              ? `Extra kilometres: ${formatPKR(booking.extraKmCharge)} (${formatPKR(extraKmFee)} per km)`
              : 'No extra-km charge'}
          </p>
        </>
      )}
    </Fact>
  );
}

function Reason({ booking }) {
  const reason = booking.status === S.DECLINED ? booking.declineReason : booking.cancelReason;
  if (!reason) return null;
  return (
    <Fact
      title={booking.status === S.DECLINED ? 'Why it was declined' : 'Why it was cancelled'}
      testId="booking-reason"
    >
      <p>{reason}</p>
    </Fact>
  );
}

/**
 * Contact, payment, odometer and reason for a booking, as its viewer needs them.
 * @param {{ booking: Record<string, any>, viewer: 'customer' | 'dealer' }} props
 */
export function BookingFacts({ booking, viewer }) {
  return (
    <div className="grid gap-6 sm:grid-cols-2">
      <Reason booking={booking} />
      <Contact booking={booking} viewer={viewer} />
      <Payment booking={booking} viewer={viewer} />
      <Odometer booking={booking} />
    </div>
  );
}
