import { useId, useRef } from 'react';

import { cn } from '../../lib/cn.js';

const NEXT_KEYS = { ArrowRight: 1, ArrowLeft: -1 };

/**
 * Tabs with an accent underline and arrow-key navigation (WAI-ARIA tabs pattern):
 * only the selected tab is in the tab order; Left/Right/Home/End move and select.
 * @param {{ label: string, tabs: Array<{ id: string, label: import('react').ReactNode,
 *   count?: number }>, value: string, onChange: (id: string) => void,
 *   children?: import('react').ReactNode, testIdPrefix?: string, className?: string }} props
 *   children: the selected tab's panel
 */
export function Tabs({ label, tabs, value, onChange, children, testIdPrefix = 'tab', className }) {
  const baseId = useId();
  const refs = useRef(new Map());
  const tabId = (id) => `${baseId}-tab-${id}`;
  const panelId = `${baseId}-panel`;

  const select = (index) => {
    const tab = tabs[(index + tabs.length) % tabs.length];
    onChange(tab.id);
    refs.current.get(tab.id)?.focus();
  };

  const onKeyDown = (event) => {
    const current = tabs.findIndex((tab) => tab.id === value);
    if (event.key in NEXT_KEYS) select(current + NEXT_KEYS[event.key]);
    else if (event.key === 'Home') select(0);
    else if (event.key === 'End') select(tabs.length - 1);
    else return;
    event.preventDefault();
  };

  return (
    <div className={className}>
      <div
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
        className="flex gap-6 overflow-x-auto overflow-y-hidden border-b border-hairline"
      >
        {tabs.map((tab) => {
          const selected = tab.id === value;
          return (
            <button
              key={tab.id}
              ref={(node) => {
                if (node) refs.current.set(tab.id, node);
                else refs.current.delete(tab.id);
              }}
              id={tabId(tab.id)}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={panelId}
              tabIndex={selected ? 0 : -1}
              data-testid={`${testIdPrefix}-${tab.id}`}
              onClick={() => onChange(tab.id)}
              className={cn(
                '-mb-px flex min-h-touch min-w-touch items-center justify-center gap-2 border-b-2 text-sm font-semibold whitespace-nowrap',
                'transition-colors duration-(--duration-fast)',
                selected
                  ? 'border-accent text-accent-fg'
                  : 'border-transparent text-fg-muted hover:text-fg',
              )}
            >
              {tab.label}
              {tab.count !== undefined && (
                <span className="tabular text-fg-muted">{tab.count}</span>
              )}
            </button>
          );
        })}
      </div>
      {children !== undefined && (
        <div
          role="tabpanel"
          id={panelId}
          aria-labelledby={tabId(value)}
          tabIndex={0}
          data-testid={`${testIdPrefix}-panel`}
          className="pt-6"
        >
          {children}
        </div>
      )}
    </div>
  );
}
