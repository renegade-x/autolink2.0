import { Car, X } from 'lucide-react';

import { Button, IconButton } from '../../components/ui/index.js';
import { COMPARE_MAX, COMPARE_MIN, compareHref, useCompare } from './CompareContext.jsx';

/** @param {{ pick: import('./CompareContext.jsx').ComparePick, onRemove: () => void }} props */
function PickChip({ pick, onRemove }) {
  return (
    <li
      className="flex min-w-0 items-center gap-2 rounded-sm border border-hairline bg-surface-2 py-1 pr-1 pl-1"
      data-testid={`compare-tray-pick-${pick.id}`}
    >
      {pick.coverUrl ? (
        <img
          src={pick.coverUrl}
          alt=""
          className="aspect-4/3 w-12 shrink-0 rounded-sm object-cover"
        />
      ) : (
        <span className="flex aspect-4/3 w-12 shrink-0 items-center justify-center rounded-sm bg-surface-3 text-fg-subtle">
          <Car aria-hidden="true" className="size-4" />
        </span>
      )}
      <span className="hidden truncate text-sm font-semibold md:inline">{pick.title}</span>
      <IconButton label={`Remove ${pick.title} from compare`} onClick={onRemove}>
        <X aria-hidden="true" />
      </IconButton>
    </li>
  );
}

/**
 * Fixed bottom bar on the results page while cars are ticked (DESIGN_SYSTEM 7):
 * the picks, how many, and "Compare N cars" from two picks on.
 */
export function CompareTray() {
  const { picks, remove, clear, limitReached } = useCompare();
  if (picks.length === 0) return null;
  const ready = picks.length >= COMPARE_MIN;
  return (
    <aside
      aria-label="Compare cars"
      className="fixed inset-x-0 bottom-0 z-(--z-sticky) border-t border-hairline bg-surface-1"
      data-compare-tray
      data-testid="compare-tray"
    >
      <div className="mx-auto flex w-full max-w-content flex-col gap-3 px-5 py-3 md:flex-row md:items-center md:px-8">
        <ul className="flex min-w-0 flex-1 gap-2">
          {picks.map((pick) => (
            <PickChip key={pick.id} pick={pick} onRemove={() => remove(pick.id)} />
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-fg-muted" role="status" data-testid="compare-tray-status">
            {limitReached
              ? `You can compare up to ${COMPARE_MAX} cars. Remove one to add another.`
              : ready
                ? `${picks.length} of ${COMPARE_MAX} picked`
                : 'Pick one more car to compare'}
          </p>
          <Button variant="ghost" size="sm" onClick={clear} data-testid="compare-tray-clear">
            Clear
          </Button>
          <Button
            to={ready ? compareHref(picks.map((p) => p.id)) : undefined}
            disabled={!ready}
            size="sm"
            data-testid="compare-tray-go"
          >
            Compare {picks.length} {picks.length === 1 ? 'car' : 'cars'}
          </Button>
        </div>
      </div>
    </aside>
  );
}
