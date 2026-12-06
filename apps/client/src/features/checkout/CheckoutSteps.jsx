import { Check } from 'lucide-react';

import { cn } from '../../lib/cn.js';

export const CHECKOUT_STEPS = Object.freeze([
  { key: 'trip', label: 'Trip' },
  { key: 'payment', label: 'Payment' },
  { key: 'done', label: 'Done' },
]);

/**
 * Trip → Payment → Done (DESIGN_SYSTEM 8.5).
 * @param {{ current: 'trip' | 'payment' | 'done' }} props
 */
export function CheckoutSteps({ current }) {
  const currentIndex = CHECKOUT_STEPS.findIndex((step) => step.key === current);
  return (
    <nav aria-label="Checkout steps" data-testid="checkout-steps">
      <ol className="grid grid-cols-3 gap-2">
        {CHECKOUT_STEPS.map((step, index) => {
          const done = index < currentIndex;
          const active = index === currentIndex;
          return (
            <li
              key={step.key}
              aria-current={active ? 'step' : undefined}
              data-testid={`checkout-step-${step.key}`}
              className={cn(
                'flex min-h-touch items-center gap-2 border-t-2 pt-2 text-sm',
                active || done ? 'border-accent' : 'border-hairline text-fg-muted',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'flex size-7 shrink-0 items-center justify-center rounded-full border text-meta',
                  active && 'border-accent bg-accent text-on-accent',
                  done && 'border-accent text-accent',
                  !active && !done && 'border-hairline',
                )}
              >
                {done ? <Check className="size-4" /> : index + 1}
              </span>
              <span className={cn(active && 'font-semibold')}>
                {step.label}
                {done && <span className="sr-only"> (done)</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
