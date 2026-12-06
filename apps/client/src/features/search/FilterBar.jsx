import {
  CATEGORY_LABELS,
  FEATURE_GROUP_LABELS,
  FEATURE_GROUPS,
  FUEL_LABELS,
  FUEL_TYPES,
  LIMITS,
  TRANSMISSION_LABELS,
  TRANSMISSIONS,
  VEHICLE_CATEGORIES,
} from '@autolink/shared';
import { useRef, useState } from 'react';

import { Button, Checkbox, FilterChip, Input, Popover, Select } from '../../components/ui/index.js';
import { useFeatures } from '../fleet/useFleet.js';
import { activeFilterCount } from './searchParams.js';

const SEAT_OPTIONS = [4, 5, 7].map((seats) => ({
  value: String(seats),
  label: `${seats} or more`,
}));

/**
 * A chip that opens a panel with a draft of its filter; Apply writes it to the URL.
 * @param {{ id: string, label: string, title: string, count: number, initial: any,
 *   onApply: (draft: any) => void, empty: any, children: (draft: any, setDraft: Function) => import('react').ReactNode,
 *   align?: 'start' | 'end' }} props
 */
function FilterPopover({ id, label, title, count, initial, empty, onApply, children, align }) {
  const [draft, setDraft] = useState(null);
  const anchorRef = useRef(null);
  const open = draft !== null;
  const close = () => setDraft(null);
  const apply = (value) => {
    onApply(value);
    close();
  };
  return (
    <div className="relative">
      <FilterChip
        ref={anchorRef}
        expanded={open}
        pressed={count > 0}
        count={count}
        onClick={() => (open ? close() : setDraft(initial))}
        data-testid={`filter-${id}`}
      >
        {label}
      </FilterChip>
      <Popover
        open={open}
        onClose={close}
        anchorRef={anchorRef}
        title={title}
        testId={`filter-${id}-panel`}
        align={align}
        footer={
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => apply(empty)}
              data-testid={`filter-${id}-clear`}
            >
              Clear
            </Button>
            <Button size="sm" onClick={() => apply(draft)} data-testid={`filter-${id}-apply`}>
              Apply
            </Button>
          </>
        }
      >
        {open && children(draft, setDraft)}
      </Popover>
    </div>
  );
}

/** Toggles one value in a list. */
const toggle = (list, value) =>
  list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

/** @param {{ id: string, values: readonly string[], labels: Record<string, string>, draft: string[], setDraft: Function }} props */
function CheckboxList({ id, values, labels, draft, setDraft }) {
  return (
    <div className="flex flex-col">
      {values.map((value) => (
        <Checkbox
          key={value}
          id={`filter-${id}-${value}`}
          name={`${id}-${value}`}
          data-testid={`filter-${id}-${value}`}
          label={labels[value]}
          checked={draft.includes(value)}
          onChange={() => setDraft(toggle(draft, value))}
        />
      ))}
    </div>
  );
}

const listFilter =
  (id, label, values, labels) =>
  ({ state, update }) => (
    <FilterPopover
      id={id}
      label={label}
      title={label}
      count={state[id]?.length ?? 0}
      initial={state[id] ?? []}
      empty={[]}
      onApply={(list) => update({ [id]: list })}
    >
      {(draft, setDraft) => (
        <CheckboxList id={id} values={values} labels={labels} draft={draft} setDraft={setDraft} />
      )}
    </FilterPopover>
  );

const CategoryFilter = listFilter('category', 'Category', VEHICLE_CATEGORIES, CATEGORY_LABELS);
const TransmissionFilter = listFilter(
  'transmission',
  'Transmission',
  TRANSMISSIONS,
  TRANSMISSION_LABELS,
);
const FuelFilter = listFilter('fuel', 'Fuel', FUEL_TYPES, FUEL_LABELS);

/** Whole rupees or empty; anything else is left out. */
const toAmount = (text) => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : undefined);

function PriceFilter({ state, update }) {
  const count = [state.priceMin, state.priceMax].filter((v) => v !== undefined).length;
  const { min, max } = LIMITS.PRICE_PER_DAY;
  return (
    <FilterPopover
      id="price"
      label="Price per day"
      title="Price per day (Rs)"
      count={count}
      initial={{ priceMin: String(state.priceMin ?? ''), priceMax: String(state.priceMax ?? '') }}
      empty={{ priceMin: '', priceMax: '' }}
      onApply={(draft) => {
        let priceMin = toAmount(draft.priceMin);
        let priceMax = toAmount(draft.priceMax);
        if (priceMin !== undefined && priceMax !== undefined && priceMin > priceMax) {
          [priceMin, priceMax] = [priceMax, priceMin];
        }
        update({ priceMin, priceMax });
      }}
    >
      {(draft, setDraft) => (
        <div className="grid grid-cols-2 gap-4">
          {['priceMin', 'priceMax'].map((key) => (
            <Input
              key={key}
              label={key === 'priceMin' ? 'Minimum' : 'Maximum'}
              name={key}
              id={`filter-${key}`}
              data-testid={`filter-${key}`}
              inputMode="numeric"
              placeholder={String(key === 'priceMin' ? min : max)}
              value={draft[key]}
              onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
            />
          ))}
        </div>
      )}
    </FilterPopover>
  );
}

function SeatsFilter({ state, update }) {
  return (
    <FilterPopover
      id="seats"
      label="Seats"
      title="Seats"
      count={state.seatsMin === undefined ? 0 : 1}
      initial={String(state.seatsMin ?? '')}
      empty=""
      onApply={(value) => update({ seatsMin: value ? Number(value) : undefined })}
    >
      {(draft, setDraft) => (
        <Select
          label="At least"
          name="seatsMin"
          id="filter-seatsMin"
          data-testid="filter-seatsMin"
          placeholder="Any"
          options={SEAT_OPTIONS}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
      )}
    </FilterPopover>
  );
}

function FeaturesFilter({ state, update }) {
  const features = useFeatures();
  return (
    <FilterPopover
      id="features"
      label="Features"
      title="Features"
      count={state.features?.length ?? 0}
      initial={state.features ?? []}
      empty={[]}
      align="end"
      onApply={(list) => update({ features: list })}
    >
      {(draft, setDraft) =>
        features.isPending ? (
          <p className="text-sm text-fg-muted">Loading features…</p>
        ) : features.isError ? (
          <p className="text-sm text-danger">Features did not load. Close this and try again.</p>
        ) : (
          <div className="flex max-h-80 flex-col gap-4 overflow-y-auto">
            {FEATURE_GROUPS.map((group) => {
              const inGroup = features.data.filter((feature) => feature.group === group);
              if (inGroup.length === 0) return null;
              return (
                <fieldset key={group} className="flex flex-col">
                  <legend className="eyebrow mb-1 text-fg-muted">
                    {FEATURE_GROUP_LABELS[group]}
                  </legend>
                  <CheckboxList
                    id="features"
                    values={inGroup.map((feature) => feature.slug)}
                    labels={Object.fromEntries(inGroup.map((f) => [f.slug, f.name]))}
                    draft={draft}
                    setDraft={setDraft}
                  />
                </fieldset>
              );
            })}
          </div>
        )
      }
    </FilterPopover>
  );
}

/**
 * The filter chip row (DESIGN_SYSTEM 8.2). Every change goes to the URL and
 * returns to page 1.
 * @param {{ state: import('./searchParams.js').SearchState,
 *   update: (patch: Record<string, any>) => void, onClear: () => void }} props
 */
export function FilterBar({ state, update, onClear }) {
  const props = { state, update };
  return (
    <div
      className="-mx-5 flex items-center gap-3 overflow-x-auto overflow-y-hidden px-5 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"
      data-testid="filter-bar"
    >
      <PriceFilter {...props} />
      <CategoryFilter {...props} />
      <TransmissionFilter {...props} />
      <FuelFilter {...props} />
      <SeatsFilter {...props} />
      <FeaturesFilter {...props} />
      <FilterChip
        pressed={state.instantBook === true}
        onClick={() => update({ instantBook: state.instantBook ? undefined : true })}
        data-testid="filter-instant-book"
      >
        Instant book
      </FilterChip>
      {activeFilterCount(state) > 0 && (
        <Button variant="ghost" size="sm" onClick={onClear} data-testid="filter-clear-all">
          Clear filters
        </Button>
      )}
    </div>
  );
}
