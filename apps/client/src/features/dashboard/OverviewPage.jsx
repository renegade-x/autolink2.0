import {
  ALERT_KINDS,
  DASHBOARD,
  formatDate,
  formatMonth,
  formatPKR,
  formatTimeLeft,
  monthRange,
  vehicleTitle,
} from '@autolink/shared';
import { Link } from 'react-router';

import {
  BarChart,
  ErrorState,
  LoadingRegion,
  PageHeader,
  Skeleton,
} from '../../components/ui/index.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { useDealerRequests } from '../bookings/useBookings.js';
import { calendarWindow, CALENDAR_VIEWS } from './calendarRange.js';
import { CalendarLegend, FleetCalendar } from './FleetCalendar.jsx';
import { AgendaList, AlertList, Panel } from './OverviewPanels.jsx';
import { OverviewStats } from './OverviewStats.jsx';
import { useDealerOverview, useEarnings, useFleetCalendar } from './useDashboard.js';

function OverviewSkeleton() {
  return (
    <LoadingRegion label="Loading your dashboard" className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-32 w-full" />
        ))}
      </div>
      <Skeleton className="h-48 w-full" />
    </LoadingRegion>
  );
}

/** The oldest requests (closest to expiry), linked to the Requests page. */
function RequestsPreview() {
  const requests = useDealerRequests();
  if (requests.isPending) return <Skeleton className="h-24 w-full" />;
  if (requests.isError) {
    return <ErrorState onRetry={requests.refetch} testId="overview-requests-error" />;
  }
  if (requests.data.length === 0) {
    return (
      <p className="text-sm text-fg-muted" data-testid="overview-requests-empty">
        No requests waiting.
      </p>
    );
  }
  return (
    <ul className="flex flex-col divide-y divide-hairline" data-testid="overview-requests-list">
      {requests.data.slice(0, DASHBOARD.OVERVIEW_REQUESTS).map((request) => (
        <li key={request.id} className="flex flex-col gap-1 py-3">
          <Link
            to={`/dealer/bookings/${request.id}`}
            className="font-semibold underline-offset-4 hover:underline"
            data-testid={`overview-request-${request.id}`}
          >
            {vehicleTitle(request.vehicle)}
          </Link>
          <p className="text-sm text-fg-muted">
            {request.customer.fullName} · {formatPKR(request.total)} · expires in{' '}
            {formatTimeLeft(request.expiresAt)}
          </p>
        </li>
      ))}
    </ul>
  );
}

function WeekCalendar({ today }) {
  const week = calendarWindow(CALENDAR_VIEWS.WEEK, today);
  const calendar = useFleetCalendar(week.from, week.to);
  return (
    <Panel
      title="This week"
      link={{ to: '/dealer/calendar', label: 'Calendar' }}
      testId="overview-calendar"
    >
      {calendar.isPending && <Skeleton className="h-40 w-full" />}
      {calendar.isError && (
        <ErrorState onRetry={calendar.refetch} testId="overview-calendar-error" />
      )}
      {calendar.data &&
        (calendar.data.vehicles.length ? (
          <>
            <FleetCalendar calendar={calendar.data} testId="overview-fleet-calendar" />
            <CalendarLegend />
          </>
        ) : (
          <p className="text-sm text-fg-muted">Add a car to see its bookings here.</p>
        ))}
    </Panel>
  );
}

function EarningsChart({ today }) {
  const from = monthRange(today, 1 - DASHBOARD.OVERVIEW_CHART_MONTHS).from;
  const { to } = monthRange(today);
  const earnings = useEarnings(from, to);
  return (
    <Panel
      title="Earnings"
      link={{ to: '/dealer/earnings', label: 'Earnings' }}
      testId="overview-earnings"
    >
      {earnings.isPending && <Skeleton className="h-48 w-full" />}
      {earnings.isError && (
        <ErrorState onRetry={earnings.refetch} testId="overview-earnings-error" />
      )}
      {earnings.data && (
        <BarChart
          title={`Earnings, last ${DASHBOARD.OVERVIEW_CHART_MONTHS} months`}
          data={earnings.data.months.map((m) => ({
            key: m.month,
            label: formatMonth(m.month),
            value: m.total,
          }))}
          highlightKey={today.slice(0, 7)}
          formatValue={formatPKR}
          testId="overview-earnings-chart"
        />
      )}
    </Panel>
  );
}

/** Dashboard Overview (PRD 5.11): stat cards, today, alerts, requests, the week and earnings. */
export function OverviewPage() {
  useDocumentTitle('Dealer dashboard');
  const overview = useDealerOverview();
  const data = overview.data;

  return (
    <div className="flex flex-col gap-6 px-5 py-8 md:px-8 md:py-10" data-testid="overview-page">
      <PageHeader
        eyebrow="Dealer dashboard"
        title="Overview"
        description={data ? formatDate(data.today, 'long') : undefined}
      />
      {overview.isPending && <OverviewSkeleton />}
      {overview.isError && <ErrorState onRetry={overview.refetch} testId="overview-error" />}
      {data && (
        <>
          <OverviewStats
            stats={data.stats}
            expiringCount={
              data.alerts.filter((a) => a.kind === ALERT_KINDS.REQUEST_EXPIRING).length
            }
          />
          {data.alerts.length > 0 && (
            <Panel title="Needs attention" testId="overview-alerts">
              <AlertList alerts={data.alerts} />
            </Panel>
          )}
          <div className="grid gap-6 lg:grid-cols-2">
            <Panel
              title="Today"
              link={{ to: '/dealer/bookings', label: 'Bookings' }}
              testId="overview-today"
            >
              <AgendaList agenda={data.agenda} />
            </Panel>
            <Panel
              title="Requests"
              link={{ to: '/dealer/requests', label: 'All requests' }}
              testId="overview-requests"
            >
              <RequestsPreview />
            </Panel>
          </div>
          <WeekCalendar today={data.today} />
          <EarningsChart today={data.today} />
        </>
      )}
    </div>
  );
}
