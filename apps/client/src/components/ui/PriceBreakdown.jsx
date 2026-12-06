import { BOOKING_RULES, formatDays, formatPKR } from '@autolink/shared';

import { cn } from '../../lib/cn.js';

/** @param {{ label: string, amount: string, testId: string, strong?: boolean }} props */
function Row({ label, amount, testId, strong = false }) {
  return (
    <div
      className={cn('flex items-baseline justify-between gap-4', strong && 'text-base font-bold')}
      data-testid={testId}
    >
      <dt className={strong ? undefined : 'text-fg-muted'}>{label}</dt>
      <dd className={cn('tabular', strong && 'text-accent-fg')}>{amount}</dd>
    </div>
  );
}

/**
 * Trip price from the shared quote() (DESIGN_SYSTEM 7): car, length discount,
 * driver, total; then the deposit and km terms, which are not part of the total.
 * @param {{ quote: import('@autolink/shared').Quote, testIdPrefix?: string, className?: string }} props
 */
export function PriceBreakdown({ quote, testIdPrefix = 'price', className }) {
  const discountName =
    quote.days >= BOOKING_RULES.MONTHLY_DISCOUNT_MIN_DAYS ? 'Monthly discount' : 'Weekly discount';
  return (
    <div className={cn('flex flex-col gap-3 text-sm', className)} data-testid={testIdPrefix}>
      <dl className="flex flex-col gap-2">
        <Row
          label={`${formatPKR(quote.dailyRate)} × ${formatDays(quote.days)}`}
          amount={formatPKR(quote.carSubtotal)}
          testId={`${testIdPrefix}-car`}
        />
        {quote.discountAmount > 0 && (
          <Row
            label={`${discountName} (${quote.discountPct}%)`}
            amount={`− ${formatPKR(quote.discountAmount)}`}
            testId={`${testIdPrefix}-discount`}
          />
        )}
        {quote.withDriver && (
          <Row
            label={`Driver, ${formatPKR(quote.driverFeePerDay)} × ${formatDays(quote.days)}`}
            amount={formatPKR(quote.driverTotal)}
            testId={`${testIdPrefix}-driver`}
          />
        )}
        <div className="border-t border-hairline pt-2">
          <Row
            label="Total"
            amount={formatPKR(quote.total)}
            testId={`${testIdPrefix}-total`}
            strong
          />
        </div>
      </dl>
      <ul className="flex flex-col gap-1 text-meta text-fg-muted">
        <li data-testid={`${testIdPrefix}-deposit`}>
          Refundable deposit {formatPKR(quote.depositAmount)}, paid at pickup.
        </li>
        <li data-testid={`${testIdPrefix}-km`}>
          {quote.kmIncluded.toLocaleString('en-PK')} km included, then {formatPKR(quote.extraKmFee)}{' '}
          per extra km.
        </li>
      </ul>
    </div>
  );
}
