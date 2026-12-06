import {
  earningsQuerySchema,
  formatDays,
  formatMonth,
  formatPKR,
  monthRange,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  todayInKarachi,
  vehicleTitle,
} from '@autolink/shared';
import { Download, Wallet } from 'lucide-react';

import {
  BarChart,
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  FormAlert,
  Input,
  LoadingRegion,
  PageHeader,
  Skeleton,
  StatCard,
} from '../../components/ui/index.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { useUrlParams } from '../../lib/useUrlParams.js';
import { earningsCsvUrl, useEarnings } from './useDashboard.js';

/** Months shown when the URL names no range: this one and the eleven before. */
const DEFAULT_MONTHS = 12;

function readRange(params) {
  const today = todayInKarachi();
  const from = params.get('from') || monthRange(today, 1 - DEFAULT_MONTHS).from;
  const to = params.get('to') || monthRange(today).to;
  const parsed = earningsQuerySchema.safeParse({ from, to });
  return {
    from,
    to,
    currentMonth: today.slice(0, 7),
    error: parsed.success ? null : parsed.error.issues.map((issue) => issue.message).join(' '),
  };
}

const share = (part, total) =>
  total > 0 ? `${Math.round((part / total) * 100)}% of earnings` : '';

const COLUMNS = [
  {
    key: 'car',
    header: 'Car',
    cell: (row) => <span className="font-semibold">{vehicleTitle(row.vehicle)}</span>,
    sortValue: (row) => vehicleTitle(row.vehicle),
  },
  {
    key: 'trips',
    header: 'Trips',
    cell: (row) => row.trips,
    sortValue: (row) => row.trips,
    className: 'text-right tabular',
  },
  {
    key: 'days',
    header: 'Days rented',
    cell: (row) => formatDays(row.days),
    sortValue: (row) => row.days,
    className: 'text-right tabular',
  },
  {
    key: 'total',
    header: 'Earnings',
    cell: (row) => formatPKR(row.total),
    sortValue: (row) => row.total,
    className: 'text-right tabular',
  },
];

function Summary({ data }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" data-testid="earnings-summary">
      <StatCard label="Earnings" value={formatPKR(data.total)} testId="earnings-total" />
      <StatCard label="Trips" value={data.trips} testId="earnings-trips" />
      {[PAYMENT_METHODS.CARD, PAYMENT_METHODS.CASH].map((method) => (
        <StatCard
          key={method}
          label={PAYMENT_METHOD_LABELS[method]}
          value={formatPKR(data.byMethod[method])}
          comparison={{ text: share(data.byMethod[method], data.total) }}
          testId={`earnings-${method}`}
        />
      ))}
    </div>
  );
}

function EarningsBody({ earnings, currentMonth }) {
  if (earnings.isPending) {
    return (
      <LoadingRegion label="Loading earnings" className="flex flex-col gap-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-60 w-full" />
      </LoadingRegion>
    );
  }
  if (earnings.isError) return <ErrorState onRetry={earnings.refetch} testId="earnings-error" />;
  const { data } = earnings;
  if (data.trips === 0) {
    return (
      <EmptyState
        icon={Wallet}
        title="No earnings in these dates"
        description="Completed trips count on the day the car comes back. Try a wider range."
        data-testid="earnings-empty"
      />
    );
  }
  return (
    <>
      <Summary data={data} />
      <section className="flex flex-col gap-4 rounded-md border border-hairline bg-surface-1 p-5">
        <h2 className="heading text-lg">By month</h2>
        <BarChart
          title="Earnings by month"
          data={data.months.map((m) => ({
            key: m.month,
            label: formatMonth(m.month),
            value: m.total,
          }))}
          highlightKey={currentMonth}
          formatValue={formatPKR}
          testId="earnings-chart"
        />
      </section>
      <section className="flex flex-col gap-4">
        <h2 className="heading text-lg">By car</h2>
        <DataTable
          columns={COLUMNS}
          rows={data.byVehicle}
          rowKey={(row) => row.vehicle.id}
          caption="Earnings by car"
          testId="earnings-by-car"
        />
      </section>
    </>
  );
}

/** Dashboard Earnings (PRD 5.11): completed trips by month, by car and by payment method. */
export function EarningsPage() {
  useDocumentTitle('Earnings');
  const [params, update] = useUrlParams();
  const range = readRange(params);
  const earnings = useEarnings(range.from, range.to, { enabled: !range.error });

  return (
    <div className="flex flex-col gap-6 px-5 py-8 md:px-8 md:py-10" data-testid="earnings-page">
      <PageHeader
        eyebrow="Dealer dashboard"
        title="Earnings"
        description="Completed trips, counted on their return date, including extra-km charges."
        actions={
          <Button
            variant="secondary"
            {...(range.error
              ? { disabled: true }
              : { href: earningsCsvUrl(range.from, range.to), download: true })}
            data-testid="earnings-csv"
          >
            <Download aria-hidden="true" className="size-4" />
            Download CSV
          </Button>
        }
      />
      <div className="grid max-w-xl gap-4 sm:grid-cols-2" data-testid="earnings-range">
        <Input
          id="earnings-from"
          name="from"
          type="date"
          label="From"
          value={range.from}
          onChange={(event) => update({ from: event.target.value || null })}
          data-testid="earnings-from"
        />
        <Input
          id="earnings-to"
          name="to"
          type="date"
          label="To"
          value={range.to}
          onChange={(event) => update({ to: event.target.value || null })}
          data-testid="earnings-to"
        />
      </div>
      <FormAlert message={range.error} testId="earnings-range-error" />
      {!range.error && <EarningsBody earnings={earnings} currentMonth={range.currentMonth} />}
    </div>
  );
}
