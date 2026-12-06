import { cn } from '../../lib/cn.js';

/** "Prestige Rentals" → "PR"; one word → its first two letters. */
export function monogram(name) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '').slice(0, 2);
  return letters.toUpperCase();
}

/**
 * Dealership logo (28 px, monogram fallback), name and "area, city" (PRD 5.2).
 * @param {{ name: string, area?: string | null, city?: string | null,
 *   logoUrl?: string | null, className?: string } & Record<string, any>} props
 */
export function DealerLine({ name, area, city, logoUrl, className, ...props }) {
  const place = [area, city].filter(Boolean).join(', ');
  return (
    <div className={cn('flex items-center gap-3', className)} {...props}>
      {logoUrl ? (
        <img
          src={logoUrl}
          alt=""
          className="size-7 shrink-0 rounded-sm object-cover"
          loading="lazy"
        />
      ) : (
        <span
          aria-hidden="true"
          className="font-wide inline-flex size-7 shrink-0 items-center justify-center rounded-sm bg-surface-3 text-label font-bold text-fg-muted"
        >
          {monogram(name)}
        </span>
      )}
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="truncate text-sm font-semibold">{name}</span>
        {place && <span className="truncate text-meta text-fg-muted">{place}</span>}
      </span>
    </div>
  );
}
