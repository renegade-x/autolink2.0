import {
  CALENDAR_BAR_KINDS,
  formatCalendarDay,
  formatRange,
  vehicleTitle,
  VEHICLE_STATUSES,
} from '@autolink/shared';
import { useRef, useState } from 'react';
import { Link } from 'react-router';

import { statusLabel } from '../../components/ui/index.js';
import { cn } from '../../lib/cn.js';
import { barColumns, orderedRange, rangeIsFree } from './calendarRange.js';

/** Bar looks (DESIGN_SYSTEM FleetCalendar). */
const BAR_STYLES = {
  [CALENDAR_BAR_KINDS.BOOKED]: 'border border-accent-fg bg-accent-fg/15 text-fg',
  [CALENDAR_BAR_KINDS.PENDING]: 'border border-dashed border-accent-fg text-fg',
  [CALENDAR_BAR_KINDS.BLACKOUT]: 'border border-hairline bg-surface-3 text-fg-muted',
};

const BAR_KIND_LABELS = {
  [CALENDAR_BAR_KINDS.BOOKED]: 'Booked',
  [CALENDAR_BAR_KINDS.PENDING]: 'Request',
  [CALENDAR_BAR_KINDS.BLACKOUT]: 'Blocked',
};

const barText = (bar) =>
  bar.kind === CALENDAR_BAR_KINDS.BLACKOUT ? bar.reason || 'Blocked' : bar.customerName;

const barLabel = (bar) =>
  [BAR_KIND_LABELS[bar.kind], bar.reference, barText(bar), formatRange(bar.startDate, bar.endDate)]
    .filter(Boolean)
    .join(', ');

const gridColumns = (count) => ({
  gridTemplateColumns: `var(--calendar-car-column) repeat(${count}, minmax(var(--calendar-day-min), 1fr))`,
  gridAutoRows: 'minmax(var(--calendar-row-height), auto)',
});

function DayHeader({ days, today }) {
  return (
    <div className="contents" role="row">
      <span
        role="columnheader"
        className="sticky left-0 z-(--z-raised) border-b border-hairline bg-surface-1 px-3 py-2 text-left eyebrow"
        style={{ gridRow: 1, gridColumn: 1 }}
      >
        Car
      </span>
      {days.map((day, i) => {
        const { weekday, day: number } = formatCalendarDay(day);
        return (
          <span
            key={day}
            role="columnheader"
            aria-label={day}
            style={{ gridRow: 1, gridColumn: i + 2 }}
            className={cn(
              'flex flex-col items-center border-b border-l border-hairline py-2 text-label',
              day === today ? 'font-bold text-accent-fg' : 'text-fg-muted',
            )}
            data-testid={day === today ? 'calendar-today' : undefined}
          >
            <span>{weekday}</span>
            <span className="tabular text-sm">{number}</span>
          </span>
        );
      })}
    </div>
  );
}

function Bar({ bar, days, row, onOpenBlackout }) {
  const { start, end, clippedStart, clippedEnd } = barColumns(bar, days);
  const classes = cn(
    'z-(--z-raised) mx-0.5 my-1.5 flex min-h-touch min-w-0 items-center truncate rounded-sm px-2 text-label font-semibold',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
    BAR_STYLES[bar.kind],
    clippedStart && 'rounded-l-none border-l-0',
    clippedEnd && 'rounded-r-none border-r-0',
  );
  const style = { gridRow: row, gridColumn: `${start + 1} / ${end + 1}` };
  const testId = `calendar-bar-${bar.id}`;
  if (bar.kind === CALENDAR_BAR_KINDS.BLACKOUT) {
    return (
      <button
        type="button"
        className={classes}
        style={style}
        aria-label={barLabel(bar)}
        onClick={() => onOpenBlackout?.(bar)}
        data-testid={testId}
        data-kind={bar.kind}
      >
        <span className="truncate">{barText(bar)}</span>
      </button>
    );
  }
  return (
    <Link
      to={`/dealer/bookings/${bar.id}`}
      className={classes}
      style={style}
      aria-label={barLabel(bar)}
      data-testid={testId}
      data-kind={bar.kind}
    >
      <span className="truncate">{barText(bar)}</span>
    </Link>
  );
}

/**
 * One car's row: name, day cells (empty future days start a blackout by click or
 * drag) and the bars on top.
 */
function CarRow({ vehicle, bars, days, today, row, selection, drag, onOpenBlackout }) {
  const selectable = Boolean(drag) && vehicle.status !== VEHICLE_STATUSES.ARCHIVED;
  const isSelected = (day) =>
    selection?.vehicleId === vehicle.id && day >= selection.from && day <= selection.to;
  return (
    <div className="contents" role="row" data-testid={`calendar-row-${vehicle.id}`}>
      <span
        role="rowheader"
        className="sticky left-0 z-(--z-raised) flex min-w-0 flex-col justify-center border-b border-hairline bg-surface-1 px-3 py-2"
        style={{ gridRow: row, gridColumn: 1 }}
      >
        <Link
          to={`/dealer/fleet/${vehicle.id}/edit`}
          className="truncate text-sm font-semibold underline-offset-4 hover:underline"
          data-testid={`calendar-car-${vehicle.id}`}
        >
          {vehicleTitle(vehicle)}
        </Link>
        {vehicle.status !== VEHICLE_STATUSES.ACTIVE && (
          <span className="text-label text-fg-subtle">
            {statusLabel(vehicle.status, 'vehicle')}
          </span>
        )}
      </span>
      {days.map((day, i) => {
        const free = day >= today && rangeIsFree(bars, day, day);
        const cellClass = cn(
          'border-b border-l border-hairline',
          day === today && 'bg-surface-2',
          isSelected(day) && 'bg-accent-fg/25',
        );
        const style = { gridRow: row, gridColumn: i + 2 };
        if (!selectable || !free) {
          return <span key={day} role="gridcell" className={cellClass} style={style} />;
        }
        return (
          <button
            key={day}
            type="button"
            role="gridcell"
            className={cn(
              cellClass,
              'min-h-touch cursor-cell hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-focus',
            )}
            style={style}
            aria-label={`Block ${vehicleTitle(vehicle)} from ${formatRange(day, day)}`}
            onPointerDown={(event) => drag.start(event, vehicle, day)}
            onPointerEnter={() => drag.extend(vehicle, day)}
            onClick={(event) => event.detail === 0 && drag.click(vehicle, day)}
            data-testid={`calendar-cell-${vehicle.id}-${day}`}
          />
        );
      })}
      {bars.map((bar) => (
        <Bar key={bar.id} bar={bar} days={days} row={row} onOpenBlackout={onOpenBlackout} />
      ))}
    </div>
  );
}

/**
 * Drag across empty days of one car to choose a blackout range; a click (or
 * Enter on a day) chooses one day. The range must stay free.
 */
function useDragSelect(barsByCar, onSelectRange) {
  const [selection, setSelection] = useState(null);
  // Mirrors `selection` for the pointerup listener, which outlives the render it came from.
  const current = useRef(null);
  const select = (next) => {
    current.current = next;
    setSelection(next);
  };
  if (!onSelectRange) return { selection: null, drag: null };
  const finish = (vehicle, range) => {
    select(null);
    onSelectRange(vehicle, { from: range.from, to: range.to });
  };
  const drag = {
    start(event, vehicle, day) {
      if (event.button !== 0) return;
      // Let pointerenter reach the other cells while the button is held.
      event.currentTarget.releasePointerCapture?.(event.pointerId);
      select({ vehicleId: vehicle.id, vehicle, anchor: day, from: day, to: day });
      const end = () => {
        window.removeEventListener('pointerup', end);
        if (current.current) finish(current.current.vehicle, current.current);
      };
      window.addEventListener('pointerup', end);
    },
    extend(vehicle, day) {
      const active = current.current;
      if (!active || active.vehicleId !== vehicle.id) return;
      const range = orderedRange(active.anchor, day);
      if (!rangeIsFree(barsByCar.get(vehicle.id) ?? [], range.from, range.to)) return;
      select({ ...active, ...range });
    },
    click(vehicle, day) {
      finish(vehicle, { from: day, to: day });
    },
  };
  return { selection, drag };
}

/**
 * Fleet calendar (PRD 5.11, DESIGN_SYSTEM): a row per car, a column per day,
 * bookings and blackouts as bars. Booking bars open the booking; blackout bars
 * call `onOpenBlackout`; with `onSelectRange`, empty days can be blocked.
 * @param {{ calendar: { days: string[], today: string, vehicles: any[], bars: any[] },
 *   onSelectRange?: (vehicle: any, range: { from: string, to: string }) => void,
 *   onOpenBlackout?: (bar: any, vehicle: any) => void, testId: string }} props
 */
export function FleetCalendar({ calendar, onSelectRange, onOpenBlackout, testId }) {
  const { days, today, vehicles, bars } = calendar;
  const barsByCar = new Map(vehicles.map((v) => [v.id, []]));
  for (const bar of bars) barsByCar.get(bar.vehicleId)?.push(bar);
  const { selection, drag } = useDragSelect(barsByCar, onSelectRange);
  const vehicleById = new Map(vehicles.map((v) => [v.id, v]));

  return (
    <div
      className="overflow-x-auto rounded-md border border-hairline bg-surface-1"
      data-testid={testId}
    >
      <div
        role="grid"
        aria-label="Fleet calendar"
        aria-rowcount={vehicles.length + 1}
        className="grid select-none"
        style={gridColumns(days.length)}
      >
        <DayHeader days={days} today={today} />
        {vehicles.map((vehicle, i) => (
          <CarRow
            key={vehicle.id}
            vehicle={vehicle}
            bars={barsByCar.get(vehicle.id)}
            days={days}
            today={today}
            row={i + 2}
            selection={selection}
            drag={drag}
            onOpenBlackout={(bar) => onOpenBlackout?.(bar, vehicleById.get(bar.vehicleId))}
          />
        ))}
      </div>
    </div>
  );
}

/** What each bar style means. */
export function CalendarLegend() {
  return (
    <ul className="flex flex-wrap gap-4 text-meta text-fg-muted" data-testid="calendar-legend">
      {Object.entries(BAR_KIND_LABELS).map(([kind, label]) => (
        <li key={kind} className="flex items-center gap-2">
          <span aria-hidden="true" className={cn('size-4 rounded-sm', BAR_STYLES[kind])} />
          {label}
        </li>
      ))}
    </ul>
  );
}
