import {
  defineAppFilters,
  type AppFilter,
  type FilterCollection,
  type FilterValues,
} from './app-filters.ts';
import type {
  DateTimeRangeFilter,
  DateTimeRangeSelection,
} from './date-time-filter.ts';
import {
  floorReference,
  type DateTimeRangeInput,
} from './date-time-range-contract.ts';
import { assertAuthoring, assertInput } from './invariant.ts';
import type { IsUnion } from './queries.ts';

/** The value an operation receives for one filter: date filters arrive resolved. */
type FilterInputValue<Filter> = Filter extends DateTimeRangeFilter
  ? DateTimeRangeInput
  : FilterValues<{ value: Filter }>['value'];

/** An operation's input: one flat field per declared filter. */
export type FilterInput<Filters extends FilterCollection> =
  keyof Filters extends never
    ? Record<string, never>
    : { [Name in keyof Filters]: FilterInputValue<Filters[Name]> };

/** Exactly the date filters, so a view knows which one sets its reporting period. */
type DateFilterNames<Filters extends FilterCollection> = {
  [Name in keyof Filters]: Filters[Name] extends DateTimeRangeFilter
    ? Name
    : never;
}[keyof Filters];

/** Filters are a literal record of known names, and at most one is a date filter:
 * it sets the view's reporting period. */
export type CheckedOperationFilters<Filters extends FilterCollection> =
  Filters &
    (string extends keyof Filters
      ? { 'Declare the filters an operation reads as an object literal': never }
      : unknown) &
    ([DateFilterNames<Filters>] extends [never]
      ? unknown
      : true extends IsUnion<DateFilterNames<Filters>>
        ? { 'An operation reads at most one date filter': never }
        : unknown);

function isDateFilter(
  filter: FilterCollection[string]
): filter is DateTimeRangeFilter {
  return filter.kind === 'dateTimeRange';
}

/** Validate an operation's filters once: unique URL keys and at most one date filter. */
export function defineOperationFilters<Filters extends FilterCollection>(
  filters: Filters
): Filters {
  defineAppFilters(filters);
  assertAuthoring(
    Object.values(filters).filter(isDateFilter).length <= 1,
    'An operation reads at most one date filter.'
  );
  return Object.freeze({ ...filters });
}

/** The name of the operation's date filter, which sets its reporting period. */
export function dateFilterName(filters: FilterCollection): string | undefined {
  for (const [name, filter] of Object.entries(filters))
    if (isDateFilter(filter)) return name;
  return undefined;
}

/** Resolve URL selections to the request the browser sends. Relative date ranges
 * resolve against one reference time so the range and its comparison agree. */
export function resolveFilterInput<Filters extends FilterCollection>(
  filters: Filters,
  values: FilterValues<Filters>,
  reference = new Date(),
  /** Round the reference down to this many milliseconds in each date filter's zone. */
  step = 0
): FilterInput<Filters> {
  const input: Record<string, unknown> = {};
  for (const [name, filter] of Object.entries(filters)) {
    const value = values[name as keyof Filters];
    input[name] =
      filter.kind === 'dateTimeRange'
        ? filter.request(
            value as DateTimeRangeSelection,
            step
              ? floorReference(reference, step, filter.policy.timeZone)
              : reference
          )
        : value;
  }
  return input as FilterInput<Filters>;
}

/** Validate untrusted operation input against the declared filters. */
export function parseFilterInput<Filters extends FilterCollection>(
  filters: Filters,
  value: unknown
): FilterInput<Filters> {
  assertInput(
    value && typeof value === 'object' && !Array.isArray(value),
    'Expected filter input.'
  );
  const fields = value as Record<string, unknown>;
  for (const name of Object.keys(fields))
    assertInput(Object.hasOwn(filters, name), `Unknown filter input: ${name}.`);
  const input: Record<string, unknown> = {};
  for (const [name, filter] of Object.entries(filters)) {
    const selected = Object.hasOwn(fields, name) ? fields[name] : undefined;
    if (filter.kind === 'dateTimeRange')
      input[name] = filter.parseInput(selected);
    else {
      assertInput(
        (filter as AppFilter<unknown>).valid(selected),
        `Invalid ${filter.label ?? name}.`
      );
      input[name] = selected;
    }
  }
  return input as FilterInput<Filters>;
}

/** The default selections, resolved: every filter operation can run with them. */
export function defaultFilterInput<Filters extends FilterCollection>(
  filters: Filters
): FilterInput<Filters> {
  return Object.fromEntries(
    Object.entries(filters).map(([name, filter]) => {
      if (filter.kind !== 'dateTimeRange') return [name, filter.defaultValue];
      const { range, comparison, selection } = filter.request(
        filter.defaultValue
      );
      return [name, { range, comparison, selection }];
    })
  ) as FilterInput<Filters>;
}

/** Every operation in an app shares one filter per name and one owner per URL key. */
export function combineOperationFilters(
  operations: Readonly<Record<string, FilterCollection>>
): FilterCollection {
  const combined: Record<string, FilterCollection[string]> = {};
  for (const [operation, filters] of Object.entries(operations))
    for (const [name, filter] of Object.entries(filters)) {
      assertAuthoring(
        !Object.hasOwn(combined, name) || combined[name] === filter,
        `Operations read different filters named ${name}; declare it once and share it (${operation}).`
      );
      combined[name] = filter;
    }
  return defineAppFilters(combined);
}
