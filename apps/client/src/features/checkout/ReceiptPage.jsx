import {
  formatDate,
  formatDays,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  vehicleTitle,
} from '@autolink/shared';
import { Printer } from 'lucide-react';
import { useParams } from 'react-router';

import {
  Button,
  ErrorState,
  Logo,
  LoadingRegion,
  PriceBreakdown,
  Skeleton,
  StatusBadge,
} from '../../components/ui/index.js';
import { isApiError } from '../../lib/api.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { NotFoundPage } from '../../pages/NotFoundPage.jsx';
import { useReceipt } from '../bookings/useBookings.js';

/** @param {{ title: string, children: import('react').ReactNode }} props */
function Block({ title, children }) {
  return (
    <section className="flex flex-col gap-2 break-inside-avoid">
      <h2 className="eyebrow">{title}</h2>
      <div className="flex flex-col gap-1 text-sm">{children}</div>
    </section>
  );
}

/** @param {{ receipt: Record<string, any> }} props */
function Receipt({ receipt }) {
  const { vehicle, dealership, customer, payment, price } = receipt;
  // The address line already names the area (as on the car page); add only the city.
  const place = [dealership.addressLine, dealership.city].filter(Boolean).join(', ');
  return (
    <article
      className="flex flex-col gap-8 rounded-md border border-hairline bg-surface-1 p-6 md:p-10 print:border-0 print:p-0"
      data-testid="receipt"
    >
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-hairline pb-6">
        <div className="flex flex-col gap-3">
          <Logo />
          <h1 className="heading text-h2-sm md:text-h2">Receipt</h1>
        </div>
        <div className="flex flex-col items-start gap-2 text-sm sm:items-end">
          <span>
            Reference{' '}
            <strong className="tabular" data-testid="receipt-reference">
              {receipt.reference}
            </strong>
          </span>
          <span className="text-fg-muted">Booked {formatDate(receipt.createdAt, 'long')}</span>
          <StatusBadge status={receipt.status} data-testid="receipt-status" />
        </div>
      </header>

      <div className="grid gap-6 sm:grid-cols-2">
        <Block title="Car">
          <p className="font-semibold" data-testid="receipt-car">
            {vehicleTitle(vehicle)}
          </p>
          <p className="text-fg-muted">
            Pickup in {vehicle.pickupArea}, {vehicle.city}
          </p>
        </Block>
        <Block title="Dealership">
          <p className="font-semibold" data-testid="receipt-dealer">
            {dealership.businessName}
          </p>
          <p className="text-fg-muted">{place}</p>
          {dealership.phone && <p className="text-fg-muted tabular">{dealership.phone}</p>}
        </Block>
        <Block title="Dates">
          <p className="font-semibold" data-testid="receipt-dates">
            {formatDate(receipt.startDate, 'long')} to {formatDate(receipt.endDate, 'long')}
          </p>
          <p className="text-fg-muted">
            {formatDays(price.days)}, {price.withDriver ? 'with driver' : 'self-drive'}
          </p>
        </Block>
        <Block title="Customer">
          <p className="font-semibold">{customer.fullName}</p>
          <p className="text-fg-muted">{customer.email}</p>
        </Block>
      </div>

      <section className="flex flex-col gap-3 border-t border-hairline pt-6 break-inside-avoid">
        <h2 className="eyebrow">Price</h2>
        <PriceBreakdown quote={price} testIdPrefix="receipt-price" />
      </section>

      <section className="border-t border-hairline pt-6 break-inside-avoid">
        <h2 className="eyebrow">Payment</h2>
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2" data-testid="receipt-payment">
          <div className="flex gap-2">
            <dt className="text-fg-muted">Method:</dt>
            <dd className="font-semibold">
              {PAYMENT_METHOD_LABELS[payment.method]}
              {payment.cardLast4 && ` ending ${payment.cardLast4}`}
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-fg-muted">Status:</dt>
            <dd className="font-semibold" data-testid="receipt-payment-status">
              {PAYMENT_STATUS_LABELS[payment.status]}
            </dd>
          </div>
          <div className="flex gap-2 sm:col-span-2">
            <dt className="text-fg-muted">Payment reference:</dt>
            <dd className="tabular">{payment.reference}</dd>
          </div>
        </dl>
      </section>
    </article>
  );
}

/** Printable receipt (PRD 5.9): the API decides who may see it. */
export function ReceiptPage() {
  const { id } = useParams();
  const receipt = useReceipt(id);
  useDocumentTitle(receipt.data ? `Receipt ${receipt.data.reference}` : 'Receipt');

  if (receipt.isError && isApiError(receipt.error) && [403, 404].includes(receipt.error.status)) {
    return <NotFoundPage />;
  }
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-5 py-8 md:px-8 md:py-12 print:max-w-none print:p-0">
      <div className="flex justify-end print:hidden">
        <Button
          variant="secondary"
          onClick={() => window.print()}
          disabled={!receipt.data}
          data-testid="receipt-print"
        >
          <Printer aria-hidden="true" className="size-4" />
          Print
        </Button>
      </div>
      {receipt.isPending && (
        <LoadingRegion label="Loading receipt" className="flex flex-col gap-4">
          <Skeleton className="h-10 w-1/3" />
          <Skeleton className="h-48 w-full" />
        </LoadingRegion>
      )}
      {receipt.isError && <ErrorState testId="receipt-error" onRetry={() => receipt.refetch()} />}
      {receipt.data && <Receipt receipt={receipt.data} />}
    </div>
  );
}
