import { parseDateTime } from '@altertable/data-app/format';
import { fromDate, toCalendarDate } from '@internationalized/date';

/** A column's raw value, used to sort and filter its rows. */
export type TableCellValue =
  | string
  | number
  | boolean
  | Date
  | null
  | undefined;

export type TableSortDirection = 'ascending' | 'descending';
export type TableSort = {
  /** ID of a sortable column: a dataset column key. Other IDs keep the supplied order. */
  column: string;
  direction: TableSortDirection;
};

/** One column's predicate. Text columns match `values`; number columns use an
 * inclusive `range`; datetime columns use inclusive calendar days (YYYY-MM-DD)
 * in the table's reporting time zone. */
export type TableColumnFilter =
  | { kind: 'values'; values: readonly string[] }
  | { kind: 'range'; min?: number; max?: number }
  | { kind: 'days'; from?: string; to?: string };

/** Active column filters by column ID. Columns without an entry are unrestricted. */
export type TableFilters = Readonly<Record<string, TableColumnFilter>>;

export type TableColumnKind = 'text' | 'number' | 'datetime';

/** One column's values, normalized once per result for sorting and filtering. */
export type ColumnValues =
  | { kind: 'text'; keys: readonly string[] }
  | { kind: 'number'; values: readonly (number | null)[] }
  | {
      kind: 'datetime';
      times: readonly (number | null)[];
      days: readonly (string | null)[];
    };

/** A calendar date as `YYYY-MM-DD`, which has no instant. */
export const calendarDay = /^\d{4}-\d{2}-\d{2}$/;

/** Text key of a value; the empty string is the missing value. */
export function textKey(value: TableCellValue): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return parseDateTime(value)?.toISOString() ?? '';
  return String(value);
}

export function normalizeColumn(
  kind: TableColumnKind,
  values: readonly TableCellValue[],
  timeZone: string
): ColumnValues {
  if (kind === 'number') {
    return {
      kind,
      values: values.map(value => {
        const number =
          typeof value === 'number'
            ? value
            : typeof value === 'string' && value.trim()
              ? Number(value)
              : NaN;
        return Number.isFinite(number) ? number : null;
      }),
    };
  }
  if (kind === 'datetime') {
    const times: (number | null)[] = [];
    const days: (string | null)[] = [];
    for (const value of values) {
      // Calendar dates have no instant; they sort and filter as their own day.
      if (typeof value === 'string' && calendarDay.test(value)) {
        times.push(Date.parse(`${value}T00:00:00Z`));
        days.push(value);
        continue;
      }
      const date =
        typeof value === 'boolean' ? null : parseDateTime(value ?? null);
      times.push(date ? date.getTime() : null);
      days.push(
        date ? toCalendarDate(fromDate(date, timeZone)).toString() : null
      );
    }
    return { kind, times, days };
  }
  return { kind, keys: values.map(textKey) };
}

/** Compare two rows of one column. Missing values stay last in both directions. */
export function compareRows(
  column: ColumnValues,
  a: number,
  b: number,
  direction: TableSortDirection,
  collator: Intl.Collator
): number {
  let left: number | string | null;
  let right: number | string | null;
  if (column.kind === 'text') {
    left = column.keys[a] || null;
    right = column.keys[b] || null;
  } else {
    const values = column.kind === 'number' ? column.values : column.times;
    left = values[a] ?? null;
    right = values[b] ?? null;
  }
  if (left === null || right === null) {
    return left === right ? 0 : left === null ? 1 : -1;
  }
  const order =
    typeof left === 'string'
      ? collator.compare(left, right as string)
      : left - (right as number);
  return direction === 'ascending' ? order : -order;
}

export function isActiveFilter(
  filter: TableColumnFilter | undefined
): filter is TableColumnFilter {
  if (!filter) return false;
  if (filter.kind === 'values') return filter.values.length > 0;
  if (filter.kind === 'range')
    return filter.min !== undefined || filter.max !== undefined;
  return !!filter.from || !!filter.to;
}

/** Whether one row passes a column filter that matches the column's kind. */
export function matchesFilter(
  column: ColumnValues,
  row: number,
  filter: TableColumnFilter
): boolean {
  if (filter.kind === 'values' && column.kind === 'text') {
    const key = column.keys[row];
    return key !== undefined && filter.values.includes(key);
  }
  if (filter.kind === 'range' && column.kind === 'number') {
    const value = column.values[row];
    return (
      value !== null &&
      value !== undefined &&
      (filter.min === undefined || value >= filter.min) &&
      (filter.max === undefined || value <= filter.max)
    );
  }
  if (filter.kind === 'days' && column.kind === 'datetime') {
    const day = column.days[row];
    return (
      !!day &&
      (!filter.from || day >= filter.from) &&
      (!filter.to || day <= filter.to)
    );
  }
  // A filter for another column kind restricts nothing.
  return true;
}

export type DistinctValue = { key: string; count: number };

/** What a column's filter editor offers, read only when the editor opens. */
export type ColumnSummary =
  | { kind: 'text'; values: readonly DistinctValue[] }
  | { kind: 'number' }
  | { kind: 'datetime'; firstDay?: string; lastDay?: string };

export function summarizeColumn(
  column: ColumnValues,
  collator: Intl.Collator
): ColumnSummary {
  switch (column.kind) {
    case 'text':
      return { kind: 'text', values: distinctValues(column.keys, collator) };
    case 'number':
      return { kind: 'number' };
    case 'datetime': {
      let firstDay: string | undefined;
      let lastDay: string | undefined;
      for (const day of column.days) {
        if (!day) continue;
        if (!firstDay || day < firstDay) firstDay = day;
        if (!lastDay || day > lastDay) lastDay = day;
      }
      return { kind: 'datetime', firstDay, lastDay };
    }
  }
}

/** Distinct text keys, most frequent first, then in collation order. */
function distinctValues(
  keys: readonly string[],
  collator: Intl.Collator
): DistinctValue[] {
  const counts = new Map<string, number>();
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  return [...counts]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || collator.compare(a.key, b.key));
}
