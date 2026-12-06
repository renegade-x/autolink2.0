import { MoreHorizontal } from 'lucide-react';
import { useState } from 'react';
import { NavLink } from 'react-router';

import { cn } from '../../lib/cn.js';
import { Sheet } from '../ui/index.js';

/**
 * @typedef {{ to: string, label: string, icon: import('react').ComponentType<any>,
 *   testId: string, end?: boolean }} NavItem
 */

/**
 * Sidebar links for dashboards. `rosso` gives the active item the 3 px rosso bar,
 * which DESIGN_SYSTEM 2.3 allows only in the dealer dashboard.
 * @param {{ label: string, items: NavItem[], rosso?: boolean, header?: import('react').ReactNode }} props
 */
export function SideNav({ label, items, rosso = false, header }) {
  return (
    <aside className="hidden w-sidebar shrink-0 border-r border-hairline bg-surface-1 lg:block">
      <div className="sticky top-16 flex flex-col gap-6 p-4">
        {header}
        <nav aria-label={label}>
          <ul className="flex flex-col gap-1">
            {items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  data-testid={item.testId}
                  className={({ isActive }) =>
                    cn(
                      'relative flex min-h-touch items-center gap-3 rounded-sm px-3 text-sm font-semibold',
                      'transition-colors duration-(--duration-fast)',
                      isActive
                        ? cn('bg-surface-2 text-fg', !rosso && 'text-accent-fg')
                        : 'text-fg-muted hover:bg-surface-2 hover:text-fg',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && rosso && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-2 left-0 w-0.75 bg-rosso"
                        />
                      )}
                      <item.icon aria-hidden="true" className="size-5 shrink-0" />
                      {item.label}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </aside>
  );
}

const BOTTOM_TAB =
  'flex min-h-touch flex-1 flex-col items-center justify-center gap-1 py-2 text-label font-semibold';

/**
 * Mobile bottom tabs: the first `visible` items, plus "More" opening a sheet with all of them.
 * @param {{ label: string, items: NavItem[], visible?: number }} props
 */
export function BottomNav({ label, items, visible = 4 }) {
  const [moreOpen, setMoreOpen] = useState(false);
  const shown = items.slice(0, visible);
  const hasMore = items.length > visible;
  const tabClass = ({ isActive }) => cn(BOTTOM_TAB, isActive ? 'text-accent-fg' : 'text-fg-muted');

  return (
    <nav
      aria-label={label}
      data-bottom-nav
      className="fixed inset-x-0 bottom-0 z-(--z-sticky) border-t border-hairline bg-surface-1 lg:hidden"
    >
      <ul className="flex">
        {shown.map((item) => (
          <li key={item.to} className="flex flex-1">
            <NavLink
              to={item.to}
              end={item.end}
              className={tabClass}
              data-testid={`${item.testId}-mobile`}
            >
              <item.icon aria-hidden="true" className="size-5" />
              {item.label}
            </NavLink>
          </li>
        ))}
        {hasMore && (
          <li className="flex flex-1">
            <button
              type="button"
              className={cn(BOTTOM_TAB, 'text-fg-muted')}
              aria-haspopup="dialog"
              onClick={() => setMoreOpen(true)}
              data-testid="nav-more"
            >
              <MoreHorizontal aria-hidden="true" className="size-5" />
              More
            </button>
          </li>
        )}
      </ul>
      {hasMore && (
        <Sheet
          open={moreOpen}
          onClose={() => setMoreOpen(false)}
          title={label}
          data-testid="nav-more-sheet"
        >
          <ul className="flex flex-col gap-1">
            {items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  onClick={() => setMoreOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-touch items-center gap-3 rounded-sm px-3 text-sm font-semibold',
                      isActive ? 'bg-surface-2 text-accent-fg' : 'text-fg hover:bg-surface-2',
                    )
                  }
                >
                  <item.icon aria-hidden="true" className="size-5" />
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </nav>
  );
}
