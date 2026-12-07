import { formatPKR, vehicleTitle } from '@autolink/shared';
import { X } from 'lucide-react';
import { Link } from 'react-router';

import { Button, IconButton } from '../../components/ui/index.js';
import { cn } from '../../lib/cn.js';
import { PHOTO_SIZES, srcSet } from '../../lib/images.js';
import { COMPARE_ROWS, evaluateRow } from './compareRows.js';

// The label column stays put while the cars scroll sideways on small screens.
const LABEL_CELL =
  'sticky left-0 z-(--z-raised) w-24 bg-bg p-3 text-left align-top text-meta font-semibold text-fg-muted md:w-48 md:p-4';
// Narrow on phones so two cars fit beside the labels, with the third peeking in.
const CAR_CELL = 'min-w-36 p-3 align-top text-sm md:min-w-56 md:p-4';

// Kept small: the header row stays on screen while the rows scroll under it.
function CarHeader({ car, onRemove }) {
  const title = vehicleTitle(car);
  return (
    <th scope="col" className={cn(CAR_CELL, 'bg-bg text-left font-normal')}>
      <div className="flex flex-col gap-2" data-testid={`compare-car-${car.id}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="aspect-16/10 w-full max-w-40 overflow-hidden rounded-sm bg-surface-2">
            {car.cover && (
              <img
                src={car.cover.urls[400]}
                srcSet={srcSet(car.cover.urls)}
                sizes={PHOTO_SIZES.thumb}
                alt=""
                className="size-full object-cover"
              />
            )}
          </div>
          <IconButton
            label={`Remove ${title} from the comparison`}
            onClick={() => onRemove(car.id)}
            className="shrink-0"
            data-testid={`compare-remove-${car.id}`}
          >
            <X aria-hidden="true" />
          </IconButton>
        </div>
        <Link
          to={`/cars/${car.id}`}
          className="heading text-sm leading-snug hover:underline"
          data-testid={`compare-car-${car.id}-link`}
        >
          {title}
        </Link>
        <p className="text-sm">
          <span className="heading text-base">{formatPKR(car.pricePerDay)}</span>
          <span className="text-fg-muted"> /day</span>
        </p>
      </div>
    </th>
  );
}

function Value({ value }) {
  if (!Array.isArray(value)) return value;
  return (
    <ul className="flex flex-col gap-1">
      {value.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

/**
 * Cars side by side: a header row with photo and price that stays in view, one
 * row per fact, the best value per row in accent text.
 * @param {{ cars: Record<string, any>[], differencesOnly: boolean,
 *   onRemove: (id: string) => void }} props
 */
export function CompareTable({ cars, differencesOnly, onRemove }) {
  const rows = COMPARE_ROWS.map((row) => ({ row, ...evaluateRow(row, cars) })).filter(
    ({ differs }) => !differencesOnly || differs,
  );

  return (
    <div className="-mx-5 overflow-x-auto px-5 md:mx-0 md:overflow-visible md:px-0">
      <table className="w-full border-collapse" data-testid="compare-table">
        <caption className="sr-only">Cars compared side by side</caption>
        <thead className="md:sticky md:top-16 md:z-(--z-sticky)">
          <tr className="border-b border-hairline">
            <td className={LABEL_CELL} />
            {cars.map((car) => (
              <CarHeader key={car.id} car={car} onRemove={onRemove} />
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td
                colSpan={cars.length + 1}
                className="p-4 text-sm text-fg-muted"
                data-testid="compare-no-differences"
              >
                These cars match on every row.
              </td>
            </tr>
          )}
          {rows.map(({ row, values, best }) => (
            <tr
              key={row.key}
              className="border-b border-hairline"
              data-testid={`compare-row-${row.key}`}
            >
              <th scope="row" className={LABEL_CELL}>
                {row.label}
              </th>
              {cars.map((car, i) => {
                const isBest = best.has(car.id);
                return (
                  <td
                    key={car.id}
                    className={cn(CAR_CELL, isBest && 'font-semibold text-accent-fg')}
                    data-testid={`compare-cell-${row.key}-${car.id}`}
                    data-best={isBest || undefined}
                  >
                    <Value value={values[i]} />
                    {isBest && <span className="sr-only"> (best value)</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td className={LABEL_CELL} />
            {cars.map((car) => (
              <td key={car.id} className={CAR_CELL}>
                <Button
                  to={`/cars/${car.id}`}
                  variant="secondary"
                  fullWidth
                  data-testid={`compare-car-${car.id}-view`}
                >
                  View and book
                </Button>
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
