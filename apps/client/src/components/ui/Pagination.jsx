import { ChevronLeft, ChevronRight } from 'lucide-react';

import { cn } from '../../lib/cn.js';

const SIBLINGS = 1;

/**
 * Page numbers to show: first, last, current ± 1, with null for a gap.
 * pageWindow(5, 10) → [1, null, 4, 5, 6, null, 10]
 */
export function pageWindow(page, pageCount) {
  const pages = new Set([1, pageCount]);
  for (let p = page - SIBLINGS; p <= page + SIBLINGS; p += 1) {
    if (p >= 1 && p <= pageCount) pages.add(p);
  }
  const sorted = [...pages].sort((a, b) => a - b);
  return sorted.flatMap((p, i) => (i > 0 && p - sorted[i - 1] > 1 ? [null, p] : [p]));
}

const SQUARE =
  'inline-flex size-touch items-center justify-center rounded-sm border text-sm font-semibold tabular ' +
  'transition-colors duration-(--duration-fast) disabled:cursor-not-allowed disabled:opacity-40';

/**
 * 44 px page squares; the current page has accent fill and aria-current="page".
 * @param {{ page: number, pageCount: number, onChange: (page: number) => void,
 *   testIdPrefix?: string, className?: string }} props
 */
export function Pagination({ page, pageCount, onChange, testIdPrefix = 'pagination', className }) {
  if (pageCount <= 1) return null;
  const idle = 'border-hairline text-fg hover:bg-surface-2';
  return (
    <nav aria-label="Pagination" className={cn('flex flex-wrap items-center gap-2', className)}>
      <button
        type="button"
        className={cn(SQUARE, idle)}
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        aria-label="Previous page"
        data-testid={`${testIdPrefix}-prev`}
      >
        <ChevronLeft aria-hidden="true" className="size-4" />
      </button>
      {pageWindow(page, pageCount).map((p, i) =>
        p === null ? (
          <span key={`gap-${i}`} aria-hidden="true" className="px-1 text-fg-subtle">
            …
          </span>
        ) : (
          <button
            key={p}
            type="button"
            className={cn(SQUARE, p === page ? 'border-accent bg-accent text-on-accent' : idle)}
            aria-current={p === page ? 'page' : undefined}
            aria-label={`Page ${p}`}
            onClick={() => onChange(p)}
            data-testid={`${testIdPrefix}-page-${p}`}
          >
            {p}
          </button>
        ),
      )}
      <button
        type="button"
        className={cn(SQUARE, idle)}
        disabled={page >= pageCount}
        onClick={() => onChange(page + 1)}
        aria-label="Next page"
        data-testid={`${testIdPrefix}-next`}
      >
        <ChevronRight aria-hidden="true" className="size-4" />
      </button>
    </nav>
  );
}
