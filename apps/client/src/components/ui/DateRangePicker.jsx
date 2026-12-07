import { addDaysToDate, daysInclusive, formatDays, LIMITS } from '@autolink/shared';
import { createContext, use, useEffect, useRef } from 'react';
import { DayPicker } from 'react-day-picker';

import { cn } from '../../lib/cn.js';
import { isoToLocalDate, localDateToIso } from '../../lib/isoDates.js';

/** Unstyled DayPicker, dressed with design tokens. */
const CLASS_NAMES = {
  root: 'relative w-full',
  months: 'flex flex-wrap justify-center gap-8',
  month: 'flex flex-col gap-3',
  month_caption: 'flex h-touch items-center justify-center',
  caption_label: 'heading text-sm',
  nav: 'absolute inset-x-0 top-0 flex justify-between',
  button_previous:
    'inline-flex size-touch items-center justify-center rounded-sm text-fg hover:bg-surface-2 disabled:opacity-30',
  button_next:
    'inline-flex size-touch items-center justify-center rounded-sm text-fg hover:bg-surface-2 disabled:opacity-30',
  chevron: 'size-5 fill-current',
  month_grid: 'border-collapse',
  weekday: 'size-touch text-label font-semibold uppercase text-fg-muted',
  day: 'p-0 text-center',
  day_button:
    'size-touch rounded-sm text-sm tabular transition-colors duration-(--duration-fast) hover:bg-surface-3 disabled:cursor-not-allowed disabled:hover:bg-transparent',
};

const MODIFIER_CLASS_NAMES = {
  today: 'font-bold text-accent-fg',
  disabled: 'text-fg-subtle line-through opacity-60',
  outside: 'invisible',
  range_middle: 'bg-surface-3',
  range_start: '[&>button]:bg-accent [&>button]:text-on-accent [&>button]:hover:bg-accent',
  range_end: '[&>button]:bg-accent [&>button]:text-on-accent [&>button]:hover:bg-accent',
};

const TestIdPrefix = createContext('dates');

/**
 * DayPicker's own button, plus a stable test id per date. Defined once (not inline)
 * so day buttons keep their identity, and focus, across renders.
 * @param {{ day: { date: Date }, modifiers: Record<string, boolean> } & Record<string, any>} props
 */
function DayButton({ day, modifiers, ...buttonProps }) {
  const testIdPrefix = use(TestIdPrefix);
  const ref = useRef(null);
  useEffect(() => {
    if (modifiers.focused) ref.current?.focus();
  }, [modifiers.focused]);
  return (
    <button
      ref={ref}
      type="button"
      data-testid={`${testIdPrefix}-day-${localDateToIso(day.date)}`}
      {...buttonProps}
    />
  );
}

/** @param {'previous' | 'next'} which */
function monthButton(which) {
  /** @param {Record<string, any>} props DayPicker's button props */
  function MonthButton(props) {
    const testIdPrefix = use(TestIdPrefix);
    return <button type="button" data-testid={`${testIdPrefix}-${which}-month`} {...props} />;
  }
  return MonthButton;
}

const COMPONENTS = {
  DayButton,
  PreviousMonthButton: monthButton('previous'),
  NextMonthButton: monthButton('next'),
};

/** What the line under the calendar says. */
function summary({ from, to }) {
  if (from && to) return `${formatDays(daysInclusive(from, to))} selected`;
  if (from) return `Pick a return date, up to ${LIMITS.RENTAL_DAYS.max} days.`;
  return 'Pick a pickup date.';
}

/**
 * Trip dates (DESIGN_SYSTEM 7): whole days, both inclusive, 1 to 30 days, from
 * today (Asia/Karachi). Booked and blocked days are disabled and a range cannot
 * cross them.
 * @param {{ value: { from?: string, to?: string }, onChange: (value: { from?: string, to?: string }) => void,
 *   today: string, unavailable?: { from: string, to: string }[], numberOfMonths?: number,
 *   testIdPrefix?: string, autoFocus?: boolean, className?: string }} props
 * `autoFocus` puts focus on the selected (or today's) date when the calendar mounts:
 * for pickers that open on demand, so keyboard users land in the grid.
 */
export function DateRangePicker({
  value,
  onChange,
  today,
  unavailable = [],
  numberOfMonths = 1,
  testIdPrefix = 'dates',
  autoFocus = false,
  className,
}) {
  const { from, to } = value;
  const disabled = [
    { before: isoToLocalDate(today) },
    ...unavailable.map((range) => ({
      from: isoToLocalDate(range.from),
      to: isoToLocalDate(range.to),
    })),
  ];
  if (from && !to) {
    // Choosing the return date: nothing past the longest rental.
    disabled.push({ after: isoToLocalDate(addDaysToDate(from, LIMITS.RENTAL_DAYS.max - 1)) });
  }

  function handleSelect(range) {
    onChange({
      from: range?.from ? localDateToIso(range.from) : undefined,
      to: range?.to ? localDateToIso(range.to) : undefined,
    });
  }

  return (
    <TestIdPrefix value={testIdPrefix}>
      <div className={cn('flex flex-col gap-3', className)} data-testid={testIdPrefix}>
        <DayPicker
          mode="range"
          selected={
            from
              ? { from: isoToLocalDate(from), to: to ? isoToLocalDate(to) : undefined }
              : undefined
          }
          onSelect={handleSelect}
          disabled={disabled}
          excludeDisabled
          resetOnSelect
          numberOfMonths={numberOfMonths}
          defaultMonth={isoToLocalDate(from ?? today)}
          startMonth={isoToLocalDate(today)}
          weekStartsOn={1}
          classNames={CLASS_NAMES}
          modifiersClassNames={MODIFIER_CLASS_NAMES}
          components={COMPONENTS}
          autoFocus={autoFocus}
        />
        <p
          className="text-meta text-fg-muted"
          aria-live="polite"
          data-testid={`${testIdPrefix}-summary`}
        >
          {summary(value)}
        </p>
      </div>
    </TestIdPrefix>
  );
}
