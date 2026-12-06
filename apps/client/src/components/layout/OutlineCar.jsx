import { cn } from '../../lib/cn.js';

/**
 * The outline-car placeholder artwork (DESIGN_SYSTEM 6), drawn in currentColor so
 * it follows the theme. Decorative: hidden from assistive tech.
 */
export function OutlineCar({ className }) {
  return (
    <svg
      viewBox="300 400 1200 480"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={cn('w-full', className)}
    >
      <line
        x1="320"
        y1="860"
        x2="1480"
        y2="860"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="6"
      />
      <g stroke="currentColor" strokeWidth="12" strokeLinejoin="round" strokeLinecap="round">
        <path d="M330 780 L355 660 Q372 610 440 598 L610 570 L755 458 Q790 430 850 430 L1080 430 Q1140 430 1180 470 L1290 578 L1385 600 Q1445 615 1455 670 L1465 780 Z" />
        <path d="M640 575 L775 472 L955 472 L955 575 Z" />
        <path d="M995 472 L1105 472 L1205 575 L995 575 Z" />
        <circle cx="525" cy="790" r="88" />
        <circle cx="1225" cy="790" r="88" />
      </g>
    </svg>
  );
}
