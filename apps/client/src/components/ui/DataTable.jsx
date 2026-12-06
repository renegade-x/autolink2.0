import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { useState } from 'react';

import { cn } from '../../lib/cn.js';

/**
 * @typedef {object} Column
 * @property {string} key
 * @property {import('react').ReactNode} header
 * @property {(row: any) => import('react').ReactNode} cell
 * @property {(row: any) => string | number | null} [sortValue] makes the column sortable
 * @property {string} [className] applied to header and cells (e.g. text-right)
 */

const compare = (a, b) => {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  return typeof a === 'number' && typeof b === 'number'
    ? a - b
    : String(a).localeCompare(String(b), 'en-PK', { sensitivity: 'base' });
};

/**
 * Sticky header, sortable columns, horizontal scroll on small screens (DESIGN_SYSTEM 7).
 * Sorting reorders the rows given (one page), it does not fetch.
 * @param {{ columns: Column[], rows: any[], rowKey: (row: any) => string, caption: string,
 *   testId: string, className?: string }} props
 */
export function DataTable({ columns, rows, rowKey, caption, testId, className }) {
  const [sort, setSort] = useState(/** @type {{ key: string, dir: 1 | -1 } | null} */ (null));
  const sortColumn = sort && columns.find((c) => c.key === sort.key);
  const shown = sortColumn
    ? [...rows].sort((a, b) => sort.dir * compare(sortColumn.sortValue(a), sortColumn.sortValue(b)))
    : rows;

  const toggle = (key) =>
    setSort((current) =>
      current?.key === key ? (current.dir === 1 ? { key, dir: -1 } : null) : { key, dir: 1 },
    );

  return (
    <div
      className={cn(
        'max-h-(--table-max-height) overflow-auto rounded-md border border-hairline',
        className,
      )}
      data-testid={testId}
    >
      <table className="w-full min-w-3xl border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 z-(--z-sticky) bg-surface-2">
          <tr>
            {columns.map((column) => {
              const active = sort?.key === column.key;
              const ariaSort = active ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined;
              const Icon = active ? (sort.dir === 1 ? ArrowUp : ArrowDown) : ArrowUpDown;
              return (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={ariaSort}
                  className={cn(
                    'eyebrow border-b border-hairline px-4 py-3 whitespace-nowrap',
                    column.className,
                  )}
                >
                  {column.sortValue ? (
                    <button
                      type="button"
                      onClick={() => toggle(column.key)}
                      className="-mx-2 inline-flex min-h-touch items-center gap-1 rounded-sm px-2 hover:bg-surface-3"
                      data-testid={`${testId}-sort-${column.key}`}
                    >
                      {column.header}
                      <Icon
                        aria-hidden="true"
                        className={cn('size-3.5', !active && 'text-fg-subtle')}
                      />
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {shown.map((row) => (
            <tr
              key={rowKey(row)}
              className="border-b border-hairline last:border-b-0 hover:bg-surface-1"
              data-testid={`${testId}-row-${rowKey(row)}`}
            >
              {columns.map((column) => (
                <td key={column.key} className={cn('px-4 py-3 align-middle', column.className)}>
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
