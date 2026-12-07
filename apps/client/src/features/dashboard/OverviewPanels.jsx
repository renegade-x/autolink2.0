import {
  AGENDA_KINDS,
  ALERT_KINDS,
  BOOKING_STATUSES,
  formatTimeLeft,
  vehicleTitle,
} from '@autolink/shared';
import { ArrowRight, CalendarCheck, Clock, ImageOff, Star } from 'lucide-react';
import { Link } from 'react-router';

import { cn } from '../../lib/cn.js';
import { useNow } from '../../lib/useNow.js';
import { stepPath } from '../fleet/vehicleForm.js';

const MINUTE_MS = 60_000;
const PHOTOS_STEP = 4;

/** A titled panel with an optional "see all" link. */
export function Panel({ title, link, children, testId }) {
  return (
    <section
      className="flex min-w-0 flex-col gap-4 rounded-md border border-hairline bg-surface-1 p-5"
      data-testid={testId}
    >
      <div className="flex items-center justify-between gap-4">
        <h2 className="heading text-lg">{title}</h2>
        {link && (
          <Link
            to={link.to}
            className="inline-flex min-h-touch items-center gap-1 text-sm font-semibold text-accent-fg hover:underline"
            data-testid={`${testId}-link`}
          >
            {link.label}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

const agendaKind = (item) =>
  item.status === BOOKING_STATUSES.CONFIRMED ? AGENDA_KINDS.PICKUP : AGENDA_KINDS.RETURN;

/** Today's pickups (confirmed, starting today) and returns (active, ending today). */
export function AgendaList({ agenda }) {
  if (agenda.length === 0) {
    return (
      <p className="text-sm text-fg-muted" data-testid="agenda-empty">
        No pickups or returns today.
      </p>
    );
  }
  return (
    <ul className="flex flex-col divide-y divide-hairline" data-testid="agenda-list">
      {agenda.map((item) => {
        const pickup = agendaKind(item) === AGENDA_KINDS.PICKUP;
        return (
          <li
            key={item.bookingId}
            className="flex items-start gap-3 py-3"
            data-testid={`agenda-${item.bookingId}`}
          >
            <CalendarCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-accent-fg" />
            <div className="flex min-w-0 flex-col gap-1">
              <Link
                to={`/dealer/bookings/${item.bookingId}`}
                className="font-semibold underline-offset-4 hover:underline"
                data-testid={`agenda-link-${item.bookingId}`}
              >
                {pickup ? 'Pickup' : 'Return'}: {vehicleTitle(item.vehicle)}
              </Link>
              <p className="text-sm text-fg-muted">
                {item.customer.fullName}
                {item.customer.phone && (
                  <>
                    {' · '}
                    <a
                      href={`tel:${item.customer.phone}`}
                      className="tabular hover:underline"
                      data-testid={`agenda-phone-${item.bookingId}`}
                    >
                      {item.customer.phone}
                    </a>
                  </>
                )}
                {' · '}
                <span className="tabular">{item.reference}</span>
                {item.withDriver && ' · with driver'}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function alertContent(alert, now) {
  const car = vehicleTitle(alert.vehicle);
  switch (alert.kind) {
    case ALERT_KINDS.REQUEST_EXPIRING:
      return {
        icon: Clock,
        tone: 'text-warning',
        to: '/dealer/requests',
        text: `Request ${alert.reference} for ${car} expires in ${formatTimeLeft(alert.expiresAt, now)}.`,
      };
    case ALERT_KINDS.LOW_RATING:
      return {
        icon: Star,
        tone: 'text-danger',
        to: `/dealer/reviews?vehicleId=${alert.vehicle.id}`,
        text: `New ${alert.rating}-star review on ${car}.${alert.replied ? '' : ' Reply to it.'}`,
      };
    default:
      return {
        icon: ImageOff,
        tone: 'text-fg-muted',
        to: stepPath(alert.vehicle.id, PHOTOS_STEP),
        text: `${car} has no photos. Add some so customers can book it.`,
      };
  }
}

const alertKey = (alert) =>
  `${alert.kind}-${alert.bookingId ?? alert.reviewId ?? alert.vehicle.id}`;

/** Requests near expiry, new low ratings and cars without photos. */
export function AlertList({ alerts }) {
  const now = useNow(MINUTE_MS);
  return (
    <ul className="flex flex-col divide-y divide-hairline" data-testid="alert-list">
      {alerts.map((alert) => {
        const { icon: Icon, tone, to, text } = alertContent(alert, now);
        const key = alertKey(alert);
        return (
          <li key={key} data-testid={`alert-${key}`}>
            <Link
              to={to}
              className="flex min-h-touch items-start gap-3 py-3 text-sm hover:underline"
            >
              <Icon aria-hidden="true" className={cn('mt-0.5 size-5 shrink-0', tone)} />
              <span>{text}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
