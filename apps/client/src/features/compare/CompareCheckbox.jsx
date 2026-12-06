import { vehicleTitle } from '@autolink/shared';

import { Checkbox } from '../../components/ui/index.js';
import { useCompare } from './CompareContext.jsx';

/**
 * "Compare" tick on a results card. Above the card's link so it can be clicked;
 * at the limit the tray explains why a fourth car was not added.
 * @param {{ car: Record<string, any> }} props
 */
export function CompareCheckbox({ car }) {
  const { isPicked, toggle } = useCompare();
  return (
    <div className="relative z-(--z-raised) self-start">
      <Checkbox
        id={`compare-${car.id}`}
        name="compare"
        label={
          <>
            Compare<span className="sr-only"> {vehicleTitle(car)}</span>
          </>
        }
        checked={isPicked(car.id)}
        onChange={() =>
          toggle({ id: car.id, title: vehicleTitle(car), coverUrl: car.cover?.urls[400] ?? null })
        }
        data-testid={`compare-toggle-${car.id}`}
      />
    </div>
  );
}
