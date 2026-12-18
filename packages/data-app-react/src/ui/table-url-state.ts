import type {
  TableColumnVisibility,
  TableSort,
} from '@altertable/data-app-visualization';
import type {
  TableColumnFilter,
  TableFilters,
} from '@altertable/data-app-visualization/internal';
import { appUrlKeys } from '@altertable/data-app/internal';
import { useMemo, useSyncExternalStore } from 'react';

import { searchParams, slug, subscribeSearch, writeSearch } from './search.ts';

/** A dataset table's sort, column filters, and shown columns, kept in the URL so
 * a shared or reloaded link shows the same table. Each value the author
 * controls stays with the author. */
export function useTableUrlState(
  dataset: string,
  {
    defaultSort,
    defaultFilters,
  }: { defaultSort?: TableSort; defaultFilters?: TableFilters }
) {
  const key = slug(dataset);
  const sortKey = `${appUrlKeys.tableSort}.${key}`;
  const filtersKey = `${appUrlKeys.tableFilters}.${key}`;
  const columnsKey = `${appUrlKeys.tableColumns}.${key}`;
  const sortParam = useSearchParam(sortKey);
  const filtersParam = useSearchParam(filtersKey);
  const columnsParam = useSearchParam(columnsKey);
  // Parsed once per URL value, so tables keep their rows while nothing changed.
  const sort = useMemo(
    () => (sortParam === null ? (defaultSort ?? null) : parseSort(sortParam)),
    [sortParam, defaultSort]
  );
  const filters = useMemo(
    () =>
      filtersParam === null
        ? (defaultFilters ?? {})
        : parseFilters(filtersParam),
    [filtersParam, defaultFilters]
  );
  const columnVisibility = useMemo(
    () => parseColumns(columnsParam),
    [columnsParam]
  );
  return {
    sort,
    setSort(sort: TableSort | null) {
      writeSearch({
        [sortKey]: sameSort(sort, defaultSort ?? null)
          ? null
          : sort
            ? `${sort.column}:${sort.direction === 'ascending' ? 'asc' : 'desc'}`
            : 'none',
      });
    },
    filters,
    setFilters(filters: TableFilters) {
      const value = JSON.stringify(filters);
      writeSearch({
        [filtersKey]:
          value === JSON.stringify(defaultFilters ?? {}) ? null : value,
      });
    },
    columnVisibility,
    setColumnVisibility(visibility: TableColumnVisibility) {
      writeSearch({
        [columnsKey]:
          Object.entries(visibility)
            .map(([id, shown]) => `${shown ? '+' : '-'}${id}`)
            .join(',') || null,
      });
    },
  };
}

function useSearchParam(name: string) {
  return useSyncExternalStore(
    subscribeSearch,
    () => searchParams().get(name),
    () => null
  );
}

function sameSort(a: TableSort | null, b: TableSort | null) {
  return a?.column === b?.column && a?.direction === b?.direction;
}

function parseSort(value: string): TableSort | null {
  const [column, direction] = value.split(':');
  if (!column || value === 'none') return null;
  return {
    column,
    direction: direction === 'desc' ? 'descending' : 'ascending',
  };
}

/** Filters from a link are untrusted: anything unreadable is dropped. */
function parseFilters(value: string | null): TableFilters {
  if (!value) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return {};
  }
  if (!parsed || typeof parsed !== 'object') return {};
  return Object.fromEntries(
    Object.entries(parsed).filter(([, filter]) => isFilter(filter))
  ) as TableFilters;
}

function isFilter(value: unknown): value is TableColumnFilter {
  if (!value || typeof value !== 'object' || !('kind' in value)) return false;
  if (value.kind === 'values')
    return (
      'values' in value &&
      Array.isArray(value.values) &&
      value.values.every(item => typeof item === 'string')
    );
  if (value.kind === 'range')
    return Object.entries(value).every(
      ([name, bound]) =>
        name === 'kind' ||
        ((name === 'min' || name === 'max') && typeof bound === 'number')
    );
  if (value.kind === 'days')
    return Object.entries(value).every(
      ([name, day]) =>
        name === 'kind' ||
        ((name === 'from' || name === 'to') &&
          typeof day === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(day))
    );
  return false;
}

function parseColumns(value: string | null): TableColumnVisibility {
  if (!value) return {};
  return Object.fromEntries(
    value
      .split(',')
      .filter(item => /^[+-]./.test(item))
      .map(item => [item.slice(1), item.startsWith('+')])
  );
}
