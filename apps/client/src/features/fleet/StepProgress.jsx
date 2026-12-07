import { Check } from 'lucide-react';
import { Link } from 'react-router';

import { cn } from '../../lib/cn.js';
import { STEPS, stepPath } from './vehicleForm.js';

/**
 * Where the dealer is in the five steps. Once the draft exists every step is a link,
 * so a dealer can jump back to fix something.
 * @param {{ current: number, vehicleId?: string }} props
 */
export function StepProgress({ current, vehicleId }) {
  return (
    <nav aria-label="Steps" data-testid="vehicle-steps">
      <p className="mb-3 text-meta text-fg-muted md:hidden">
        Step {current} of {STEPS.length}: {STEPS[current - 1].label}
      </p>
      <ol className="grid grid-cols-5 gap-2">
        {STEPS.map((step) => {
          const done = step.number < current;
          const active = step.number === current;
          const content = (
            <>
              <span
                aria-hidden="true"
                className={cn(
                  'flex size-7 shrink-0 items-center justify-center rounded-full border text-meta',
                  active && 'border-accent bg-accent text-on-accent',
                  done && 'border-accent text-accent',
                  !active && !done && 'border-hairline text-fg-muted',
                )}
              >
                {done ? <Check className="size-4" /> : step.number}
              </span>
              <span className={cn('hidden text-sm md:inline', !active && 'text-fg-muted')}>
                {step.label}
              </span>
            </>
          );
          const classes = cn(
            'flex min-h-touch items-center gap-2 border-t-2 pt-2',
            active || done ? 'border-accent' : 'border-hairline',
          );
          return (
            <li key={step.key} data-testid={`vehicle-step-${step.number}`}>
              {vehicleId && !active ? (
                <Link
                  to={stepPath(vehicleId, step.number)}
                  className={cn(classes, 'hover:text-fg')}
                  data-testid={`vehicle-step-link-${step.number}`}
                  aria-label={`Step ${step.number}: ${step.label}`}
                >
                  {content}
                </Link>
              ) : (
                <span
                  className={classes}
                  aria-current={active ? 'step' : undefined}
                  aria-label={`Step ${step.number}: ${step.label}`}
                >
                  {content}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
