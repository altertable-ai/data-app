import type {
  TableColumnVisibility,
  TableSort,
} from '@altertable/data-app-visualization';
import type {
  TableColumnFilter,
  TableFilters,
} from '@altertable/data-app-visualization/internal';
import { parseDateTime } from '@altertable/data-app/format';
import { appUrlKeys } from '@altertable/data-app/internal';
import { useMemo, useSyncExternalStore } from 'react';

import { searchParams, slug, subscribeSearch, writeSearch } from './search.ts';

/** What a saved table state needs to know about a column to trust a link. */
type UrlColumn = { id: string; type?: 'text' | 'number' | 'datetime' };

/** A dataset table's sort, column filters, and shown columns, kept in the URL so
 * a shared or reloaded link shows the same table. Each value the author
 * controls stays with the author. */
export function useTableUrlState(
  dataset: string,
  columns: readonly UrlColumn[],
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
    () =>
      sortParam === null
        ? (defaultSort ?? null)
        : parseSort(sortParam, columns),
    [sortParam, defaultSort, columns]
  );
  const filters = useMemo(
    () =>
      filtersParam === null
        ? (defaultFilters ?? {})
        : parseFilters(filtersParam, columns),
    [filtersParam, defaultFilters, columns]
  );
  const columnVisibility = useMemo(
    () => parseColumns(columnsParam, columns),
    [columnsParam, columns]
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

function parseSort(
  value: string,
  columns: readonly UrlColumn[]
): TableSort | null {
  // A column ID may contain the separator, so the direction is what follows the last.
  const split = value.lastIndexOf(':');
  const column = value.slice(0, Math.max(0, split));
  const direction = value.slice(split + 1);
  if (!columns.some(({ id }) => id === column)) return null;
  return {
    column,
    direction: direction === 'desc' ? 'descending' : 'ascending',
  };
}

const filterKinds = {
  text: 'values',
  number: 'range',
  datetime: 'days',
} as const;

/** Filters from a link are untrusted: anything unreadable is dropped, and so is
 * a filter no column can show, which a person could neither see nor remove. */
function parseFilters(
  value: string | null,
  columns: readonly UrlColumn[]
): TableFilters {
  if (!value) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return {};
  }
  if (!parsed || typeof parsed !== 'object') return {};
  return Object.fromEntries(
    columns.flatMap(({ id, type = 'text' }) => {
      const filter: unknown = Object.hasOwn(parsed, id)
        ? (parsed as Record<string, unknown>)[id]
        : undefined;
      return isFilter(filter) && filter.kind === filterKinds[type]
        ? [[id, filter]]
        : [];
    })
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
          parseDateTime(`${day}T00:00:00Z`) !== null)
    );
  return false;
}

/** The first column names each row and always shows, so a link cannot set it. */
function parseColumns(
  value: string | null,
  columns: readonly UrlColumn[]
): TableColumnVisibility {
  if (!value) return {};
  const optional = columns.slice(1);
  return Object.fromEntries(
    value
      .split(',')
      .filter(item => /^[+-]./.test(item))
      .map(item => [item.slice(1), item.startsWith('+')] as const)
      .filter(([column]) => optional.some(({ id }) => id === column))
  );
}
