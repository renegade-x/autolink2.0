/**
 * Pieces the admin Users and Listings pages share: the search and filter bar,
 * the loading / error / empty states around a table, and the pager.
 */
import { LIMITS } from '@autolink/shared';
import { Search } from 'lucide-react';
import { useState } from 'react';

import {
  Button,
  EmptyState,
  ErrorState,
  Input,
  LoadingRegion,
  Pagination,
  Select,
  Skeleton,
} from '../../components/ui/index.js';

/**
 * Search box (applied on submit) and select filters, all kept in the URL.
 * Remount it with `key={q}` so the box follows the URL on back and forward.
 * @param {{ prefix: string, searchLabel: string, placeholder: string, q: string,
 *   selects: Array<{ name: string, label: string, placeholder: string,
 *     options: Array<{ value: string, label: string }>, value: string }>,
 *   update: (next: Record<string, unknown>) => void }} props
 */
export function AdminFilters({ prefix, searchLabel, placeholder, q, selects, update }) {
  const [text, setText] = useState(q);
  const filtered = q || selects.some((s) => s.value);
  const clear = () =>
    update({ q: null, page: null, ...Object.fromEntries(selects.map((s) => [s.name, null])) });
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-end" data-testid={`${prefix}-filters`}>
      <form
        role="search"
        className="flex flex-1 items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          update({ q: text.trim() || null, page: null });
        }}
      >
        <Input
          id={`${prefix}-q`}
          name="q"
          type="search"
          label={searchLabel}
          placeholder={placeholder}
          maxLength={LIMITS.SEARCH_TEXT_MAX}
          value={text}
          onChange={(event) => setText(event.target.value)}
          className="flex-1"
          data-testid={`${prefix}-q`}
        />
        <Button type="submit" variant="secondary" data-testid={`${prefix}-search`}>
          <Search aria-hidden="true" className="size-4" />
          Search
        </Button>
      </form>
      <div className="grid gap-4 sm:grid-cols-2 lg:flex">
        {selects.map((s) => (
          <Select
            key={s.name}
            id={`${prefix}-${s.name}`}
            name={s.name}
            label={s.label}
            placeholder={s.placeholder}
            options={s.options}
            value={s.value}
            onChange={(event) => update({ [s.name]: event.target.value, page: null })}
            data-testid={`${prefix}-${s.name}`}
          />
        ))}
      </div>
      {filtered && (
        <Button variant="ghost" onClick={clear} data-testid={`${prefix}-clear`}>
          Clear filters
        </Button>
      )}
    </div>
  );
}

/**
 * The table, or its loading skeleton, error or empty state.
 * @param {{ list: import('@tanstack/react-query').UseQueryResult<any>, prefix: string,
 *   label: string, empty: { icon: import('react').ComponentType<any>, title: string,
 *   description: string }, children: (items: any[]) => import('react').ReactNode }} props
 */
export function AdminListBody({ list, prefix, label, empty, children }) {
  if (list.isPending) {
    return (
      <LoadingRegion label={label} className="flex flex-col gap-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-14 w-full" />
        ))}
      </LoadingRegion>
    );
  }
  if (list.isError) return <ErrorState onRetry={list.refetch} testId={`${prefix}-error`} />;
  if (list.data.total === 0) {
    return (
      <EmptyState
        icon={empty.icon}
        title={empty.title}
        description={empty.description}
        data-testid={`${prefix}-empty`}
      />
    );
  }
  return children(list.data.items);
}

/**
 * @param {{ list: import('@tanstack/react-query').UseQueryResult<any>, page: number,
 *   pageSize: number, prefix: string, update: (next: Record<string, unknown>) => void }} props
 */
export function AdminPager({ list, page, pageSize, prefix, update }) {
  const pageCount = list.data ? Math.ceil(list.data.total / pageSize) : 0;
  if (pageCount < 2) return null;
  return (
    <Pagination
      page={page}
      pageCount={pageCount}
      onChange={(next) => update({ page: next === 1 ? null : next })}
      testIdPrefix={`${prefix}-page`}
      className="self-center"
    />
  );
}
