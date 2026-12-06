import {
  ACTORS,
  formatDate,
  formatDays,
  formatPKR,
  formatTimeLeft,
  PAYMENT_METHOD_LABELS,
  vehicleTitle,
} from '@autolink/shared';
import { Clock, Inbox } from 'lucide-react';
import { Link } from 'react-router';

import {
  EmptyState,
  ErrorState,
  LoadingRegion,
  PageHeader,
  Skeleton,
} from '../../components/ui/index.js';
import { cn } from '../../lib/cn.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { useNow } from '../../lib/useNow.js';
import { BookingActions } from './BookingActions.jsx';
import { useDealerRequests } from './useBookings.js';

const MINUTE_MS = 60_000;
/** Under this much time left the countdown turns to the warning colour. */
const URGENT_MS = 2 * 60 * MINUTE_MS;

/** @param {{ request: Record<string, any>, now: Date }} props */
function RequestCard({ request, now }) {
  const left = new Date(request.expiresAt).getTime() - now.getTime();
  return (
    <li
      className="flex flex-col gap-4 rounded-md border border-hairline bg-surface-1 p-5"
      data-testid={`request-${request.id}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <Link
            to={`/dealer/bookings/${request.id}`}
            className="font-bold underline-offset-4 hover:underline"
            data-testid={`request-${request.id}-link`}
          >
            {vehicleTitle(request.vehicle)}
          </Link>
          <p className="text-sm text-fg-muted">
            {request.customer.fullName} · <span className="tabular">{request.reference}</span>
          </p>
        </div>
        <p
          className={cn(
            'flex items-center gap-2 text-sm font-semibold tabular',
            left < URGENT_MS ? 'text-warning' : 'text-fg-muted',
          )}
          data-testid={`request-${request.id}-time-left`}
        >
          <Clock aria-hidden="true" className="size-4" />
          {left > 0 ? `${formatTimeLeft(request.expiresAt, now)} left` : 'Expired'}
        </p>
      </div>
      <p className="text-sm">
        {formatDate(request.startDate)} to {formatDate(request.endDate)} ·{' '}
        {formatDays(request.days)} · {request.withDriver ? 'with driver' : 'self-drive'} ·{' '}
        <strong className="tabular">{formatPKR(request.total)}</strong> by{' '}
        {PAYMENT_METHOD_LABELS[request.paymentMethod].toLowerCase()}
      </p>
      <BookingActions
        booking={request}
        actor={ACTORS.DEALER}
        testId={`request-${request.id}-actions`}
      />
    </li>
  );
}

function RequestsBody({ requests, now }) {
  if (requests.isPending) {
    return (
      <LoadingRegion label="Loading requests" className="flex flex-col gap-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-36 w-full" />
        ))}
      </LoadingRegion>
    );
  }
  if (requests.isError) return <ErrorState onRetry={requests.refetch} testId="requests-error" />;
  if (requests.data.length === 0) {
    return (
      <EmptyState
        icon={Inbox}
        title="No requests waiting"
        description="New booking requests appear here for you to accept or decline."
        data-testid="requests-empty"
      />
    );
  }
  return (
    <ul className="flex flex-col gap-4" data-testid="requests-list">
      {requests.data.map((request) => (
        <RequestCard key={request.id} request={request} now={now} />
      ))}
    </ul>
  );
}

/** Dashboard Requests (PRD 5.11): pending requests, closest to expiry first. */
export function RequestsPage() {
  useDocumentTitle('Requests');
  const requests = useDealerRequests();
  const now = useNow(MINUTE_MS);
  return (
    <div className="flex flex-col gap-8 px-5 py-8 md:px-8 md:py-10" data-testid="requests-page">
      <PageHeader
        eyebrow="Dealer dashboard"
        title="Requests"
        description="Answer within 24 hours. Unanswered requests expire and the customer is not charged."
      />
      <RequestsBody requests={requests} now={now} />
    </div>
  );
}
