import { ArrowLeft } from 'lucide-react';

import { Button } from '../../../components/ui/index.js';
import { stepPath } from '../vehicleForm.js';

/**
 * Back and Next at the foot of a step. Next submits the step's form (save on Next).
 * @param {{ vehicleId?: string, step: number, saving?: boolean, nextLabel?: string,
 *   type?: 'submit' | 'button', onNext?: () => void, children?: import('react').ReactNode }} props
 */
export function StepActions({
  vehicleId,
  step,
  saving = false,
  nextLabel = 'Save and continue',
  type = 'submit',
  onNext,
  children,
}) {
  return (
    <div className="flex flex-col-reverse gap-3 border-t border-hairline pt-6 md:flex-row md:items-center md:justify-between">
      {step > 1 && vehicleId ? (
        <Button variant="ghost" to={stepPath(vehicleId, step - 1)} data-testid="vehicle-step-back">
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back
        </Button>
      ) : (
        <Button variant="ghost" to="/dealer/fleet" data-testid="vehicle-step-cancel">
          Back to fleet
        </Button>
      )}
      <div className="flex flex-col gap-3 md:flex-row">
        {children}
        <Button type={type} loading={saving} onClick={onNext} data-testid="vehicle-step-next">
          {nextLabel}
        </Button>
      </div>
    </div>
  );
}
