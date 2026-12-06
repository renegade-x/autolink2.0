import { formatMonth, formatRange, isIsoDate, todayInKarachi } from '@autolink/shared';
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useState } from 'react';

import {
  Button,
  EmptyState,
  ErrorState,
  IconButton,
  LoadingRegion,
  PageHeader,
  SegmentedControl,
  Skeleton,
} from '../../components/ui/index.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { useUrlParams } from '../../lib/useUrlParams.js';
import { BlackoutDialog } from './BlackoutDialog.jsx';
import { CALENDAR_VIEWS, calendarWindow, shiftWindow } from './calendarRange.js';
import { CalendarLegend, FleetCalendar } from './FleetCalendar.jsx';
import { useFleetCalendar } from './useDashboard.js';

const VIEW_OPTIONS = [
  { value: CALENDAR_VIEWS.WEEK, label: 'Week' },
  { value: CALENDAR_VIEWS.MONTH, label: 'Month' },
];

/** View and anchor date from the URL; anything unknown falls back to this week. */
function readWindow(params) {
  const view =
    params.get('view') === CALENDAR_VIEWS.MONTH ? CALENDAR_VIEWS.MONTH : CALENDAR_VIEWS.WEEK;
  const date = params.get('date');
  const anchor = isIsoDate(date) ? date : todayInKarachi();
  return { view, anchor, ...calendarWindow(view, anchor) };
}

function Toolbar({ window: w, update }) {
  const title =
    w.view === CALENDAR_VIEWS.MONTH
      ? formatMonth(w.from.slice(0, 7), 'long')
      : formatRange(w.from, w.to);
  const go = (step) => update({ date: shiftWindow(w.view, w.anchor, step) });
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex items-center gap-2">
        <IconButton label="Previous" onClick={() => go(-1)} data-testid="calendar-prev">
          <ChevronLeft aria-hidden="true" className="size-5" />
        </IconButton>
        <IconButton label="Next" onClick={() => go(1)} data-testid="calendar-next">
          <ChevronRight aria-hidden="true" className="size-5" />
        </IconButton>
        <h2 className="heading text-lg" aria-live="polite" data-testid="calendar-title">
          {title}
        </h2>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => update({ date: null })}
          data-testid="calendar-today-button"
        >
          Today
        </Button>
      </div>
      <SegmentedControl
        label="View"
        hideLabel
        name="calendar-view"
        options={VIEW_OPTIONS}
        value={w.view}
        onChange={(view) => update({ view: view === CALENDAR_VIEWS.WEEK ? null : view })}
      />
    </div>
  );
}

function CalendarBody({ calendar, onSelectRange, onOpenBlackout }) {
  if (calendar.isPending) {
    return (
      <LoadingRegion label="Loading calendar" className="flex flex-col gap-2">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-14 w-full" />
        ))}
      </LoadingRegion>
    );
  }
  if (calendar.isError) return <ErrorState onRetry={calendar.refetch} testId="calendar-error" />;
  if (calendar.data.vehicles.length === 0) {
    return (
      <EmptyState
        icon={CalendarDays}
        title="No cars yet"
        description="Add a car and its bookings and blocked dates show here."
        action={
          <Button to="/dealer/fleet/new" data-testid="calendar-add-car">
            <Plus aria-hidden="true" className="size-4" />
            Add a car
          </Button>
        }
        data-testid="calendar-empty"
      />
    );
  }
  return (
    <FleetCalendar
      calendar={calendar.data}
      onSelectRange={onSelectRange}
      onOpenBlackout={onOpenBlackout}
      testId="fleet-calendar"
    />
  );
}

/** Dashboard Calendar (PRD 5.11): week or month, bars per car, drag to block dates. */
export function CalendarPage() {
  useDocumentTitle('Calendar');
  const [params, update] = useUrlParams();
  const w = readWindow(params);
  const calendar = useFleetCalendar(w.from, w.to);
  const [dialog, setDialog] = useState(null);

  return (
    <div className="flex flex-col gap-6 px-5 py-8 md:px-8 md:py-10" data-testid="calendar-page">
      <PageHeader
        eyebrow="Dealer dashboard"
        title="Calendar"
        description="Drag across free days on a car, or select a day, to block dates."
      />
      <Toolbar window={w} update={update} />
      <CalendarBody
        calendar={calendar}
        onSelectRange={(vehicle, range) => setDialog({ vehicle, range })}
        onOpenBlackout={(block, vehicle) => setDialog({ vehicle, block })}
      />
      <CalendarLegend />
      <BlackoutDialog state={dialog} onClose={() => setDialog(null)} />
    </div>
  );
}
