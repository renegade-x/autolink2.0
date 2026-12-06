import { CITIES, RENTAL_KINDS } from '@autolink/shared';
import { useState } from 'react';

import { Button, SegmentedControl, Select } from '../../components/ui/index.js';
import { cn } from '../../lib/cn.js';
import { DatesField } from './DatesField.jsx';

const RENTAL_OPTIONS = [
  { value: RENTAL_KINDS.SELF_DRIVE, label: 'Self-drive' },
  { value: RENTAL_KINDS.WITH_DRIVER, label: 'With driver' },
];
const CITY_OPTIONS = CITIES.map((city) => ({ value: city, label: city }));

/**
 * Home and results search (PRD 5.5): rental kind, city and dates. Dates are
 * optional; a half-picked range is not submitted.
 * @param {{ initial: { city?: string, from?: string, to?: string, driver?: string },
 *   onSubmit: (search: { city?: string, from?: string, to?: string, driver?: string }) => void,
 *   className?: string }} props
 */
export function SearchPanel({ initial, onSubmit, className }) {
  const [driver, setDriver] = useState(initial.driver ?? RENTAL_KINDS.SELF_DRIVE);
  const [city, setCity] = useState(initial.city ?? '');
  const [dates, setDates] = useState({ from: initial.from, to: initial.to });

  function submit(event) {
    event.preventDefault();
    const complete = dates.from && dates.to;
    onSubmit({
      driver,
      city: city || undefined,
      from: complete ? dates.from : undefined,
      to: complete ? dates.to : undefined,
    });
  }

  return (
    <form
      onSubmit={submit}
      aria-label="Search cars"
      data-testid="search-panel"
      className={cn(
        'grid gap-4 rounded-md border border-hairline bg-surface-1 p-5 sm:grid-cols-2 sm:items-end md:p-6 lg:grid-cols-[auto_1fr_1.4fr_auto]',
        className,
      )}
    >
      <SegmentedControl
        label="Rental"
        name="search-driver"
        options={RENTAL_OPTIONS}
        value={driver}
        onChange={setDriver}
      />
      <Select
        label="City"
        name="city"
        id="search-city"
        data-testid="search-city"
        placeholder="Any city"
        options={CITY_OPTIONS}
        value={city}
        onChange={(event) => setCity(event.target.value)}
      />
      <DatesField value={dates} onChange={setDates} idPrefix="search" />
      <Button type="submit" data-testid="search-submit">
        Search
      </Button>
    </form>
  );
}
