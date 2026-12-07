import { formatRange, todayInKarachi } from '@autolink/shared';
import { CalendarDays } from 'lucide-react';
import { lazy, Suspense, useRef, useState } from 'react';

import { Button, LoadingRegion, Popover, Skeleton } from '../../components/ui/index.js';
import { cn } from '../../lib/cn.js';

// The calendar (react-day-picker and date-fns) loads when it is first wanted, not
// with every page that shows the dates button (first-load budget, PRD 7).
const loadPicker = () => import('../../components/ui/DateRangePicker.jsx');
const DateRangePicker = lazy(() => loadPicker().then((m) => ({ default: m.DateRangePicker })));

function PickerFallback() {
  return (
    <LoadingRegion label="Loading calendar">
      <Skeleton className="h-80 w-72" />
    </LoadingRegion>
  );
}

/**
 * Pickup and return as one field: a button that opens the range calendar.
 * @param {{ value: { from?: string, to?: string },
 *   onChange: (value: { from?: string, to?: string }) => void,
 *   idPrefix: string, unavailable?: { from: string, to: string }[],
 *   emptyLabel?: string, align?: 'start' | 'end' }} props
 */
export function DatesField({
  value,
  onChange,
  idPrefix,
  unavailable = [],
  emptyLabel = 'Any dates',
  align,
}) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef(null);
  const label = value.from && value.to ? formatRange(value.from, value.to) : emptyLabel;
  const labelId = `${idPrefix}-dates-label`;
  const buttonId = `${idPrefix}-dates`;
  return (
    <div className="relative flex flex-col gap-2">
      <span
        id={labelId}
        className="text-label font-semibold uppercase tracking-label text-fg-muted"
      >
        Dates
      </span>
      <button
        ref={anchorRef}
        type="button"
        id={buttonId}
        aria-labelledby={`${labelId} ${buttonId}`}
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
        onPointerEnter={loadPicker}
        onFocus={loadPicker}
        data-testid={buttonId}
        className="flex h-control items-center gap-3 rounded-sm border border-hairline bg-surface-2 px-4 text-left hover:border-fg-subtle"
      >
        <CalendarDays aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
        <span className={cn('truncate', !value.from && 'text-fg-muted')}>{label}</span>
      </button>
      <Popover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={anchorRef}
        title="Pickup and return"
        testId={`${buttonId}-panel`}
        panelClassName="w-auto"
        align={align}
        footer={
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onChange({ from: undefined, to: undefined })}
              data-testid={`${buttonId}-clear`}
            >
              Clear dates
            </Button>
            <Button
              size="sm"
              onClick={() => setOpen(false)}
              disabled={Boolean(value.from) && !value.to}
              data-testid={`${buttonId}-done`}
            >
              Done
            </Button>
          </>
        }
      >
        <Suspense fallback={<PickerFallback />}>
          <DateRangePicker
            value={value}
            onChange={onChange}
            today={todayInKarachi()}
            unavailable={unavailable}
            numberOfMonths={2}
            testIdPrefix={`${idPrefix}-calendar`}
            autoFocus
          />
        </Suspense>
      </Popover>
    </div>
  );
}
