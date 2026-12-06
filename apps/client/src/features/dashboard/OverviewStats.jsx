import { formatPKR } from '@autolink/shared';

import { StatCard } from '../../components/ui/index.js';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function earningsComparison({ lastMonth, changePct }) {
  if (changePct === null) return { text: `${formatPKR(lastMonth)} last month`, tone: 'muted' };
  if (changePct === 0) return { text: 'Same as last month', tone: 'muted' };
  return changePct > 0
    ? { text: `Up ${changePct}% on last month`, tone: 'success' }
    : { text: `Down ${-changePct}% on last month`, tone: 'danger' };
}

/**
 * The five Overview stat cards (PRD 5.11).
 * @param {{ stats: Record<string, any>, expiringCount: number }} props
 */
export function OverviewStats({ stats, expiringCount }) {
  const { utilisation, earnings, rating } = stats;
  return (
    <div
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5"
      data-testid="overview-stats"
    >
      <StatCard
        label="Pending requests"
        value={stats.pendingRequests}
        to="/dealer/requests"
        comparison={
          expiringCount > 0
            ? { text: `${plural(expiringCount, 'request')} near expiry`, tone: 'danger' }
            : { text: stats.pendingRequests ? 'Answer within 24 hours' : 'All answered' }
        }
        testId="stat-pending"
      />
      <StatCard
        label="Today"
        value={stats.pickupsToday + stats.returnsToday}
        to="/dealer/bookings"
        comparison={{
          text: `${plural(stats.pickupsToday, 'pickup')} · ${plural(stats.returnsToday, 'return')}`,
        }}
        testId="stat-today"
      />
      <StatCard
        label="Utilisation this month"
        value={utilisation.pct === null ? '–' : `${utilisation.pct}%`}
        to="/dealer/calendar?view=month"
        comparison={{
          text:
            utilisation.availableDays > 0
              ? `${utilisation.bookedDays} of ${utilisation.availableDays} car-days booked`
              : 'No listed cars',
        }}
        testId="stat-utilisation"
      />
      <StatCard
        label="Earnings this month"
        value={formatPKR(earnings.thisMonth)}
        to="/dealer/earnings"
        comparison={earningsComparison(earnings)}
        testId="stat-earnings"
      />
      <StatCard
        label="Average rating"
        value={rating.average === null ? '–' : rating.average.toFixed(1)}
        to="/dealer/reviews"
        comparison={{
          text: rating.count ? `From ${plural(rating.count, 'review')}` : 'No reviews yet',
        }}
        testId="stat-rating"
      />
    </div>
  );
}
