import { formatDate } from '@altertable/data-app/format';
import {
  assertAuthoring,
  invariant,
  type DateTimeRangeRequest,
  type DateTimeRangeSelection,
  type AppFilter,
  type FilterValues,
  type FilterCollection,
  type ChoiceFilter,
} from '@altertable/data-app/internal';
import { parseDate } from '@internationalized/date';

import { pageScope, type FilterScope } from './filter-scope.ts';

declare const filterPatch: unique symbol;
declare const breakdownValue: unique symbol;

export class FilterTarget<Patch> {
  declare readonly [filterPatch]: Patch;
}
export class BreakdownTarget<Value extends string> {
  declare readonly [breakdownValue]: Value;
}
export type FilterPatch<Collection extends FilterCollection> = Partial<{
  [Key in keyof Collection]: Extract<
    Collection[Key]['presentation'],
    { group: 'display' }
  > extends never
    ? FilterValues<Collection>[Key]
    : never;
}>;
/** A view's filters; its operation input has one field per filter. */
type TargetDefinition = {
  owner: object;
  filters: FilterCollection;
  /** The display choice a breakdown target changes. */
  key?: string;
};
const targets = new WeakMap<object, TargetDefinition>();
export function createFilterTarget<Collection extends FilterCollection>(
  definition: TargetDefinition
): FilterTarget<FilterPatch<Collection>> {
  const target = new FilterTarget<FilterPatch<Collection>>();
  targets.set(target, definition);
  return target;
}
export function createBreakdownTarget<Value extends string>(
  definition: TargetDefinition & { key: string }
): BreakdownTarget<Value> {
  const filter = definition.filters[definition.key];
  assertAuthoring(
    filter?.kind === 'choice' && filter.presentation?.group === 'display',
    'Choose a displayChoice() filter.'
  );
  const target = new BreakdownTarget<Value>();
  targets.set(target, definition);
  return target;
}
function breakdownDefinition(target: BreakdownTarget<string>) {
  const definition = targets.get(target);
  const key = definition?.key;
  invariant(
    definition && key !== undefined,
    'Breakdown targets come from view.breakdown().'
  );
  return { ...definition, key };
}
/** Each filter's value in its scope, which is the page's unless a panel keeps its own. */
export function appliedValues(
  filters: FilterCollection,
  scope: FilterScope = pageScope
): Record<string, unknown> {
  const params = scope.params();
  return Object.fromEntries(
    Object.entries(filters).map(([name, filter]) => [name, filter.read(params)])
  );
}
function searchChanges(
  filters: FilterCollection,
  values: Record<string, unknown>
): Record<string, string | null> {
  return Object.assign(
    {},
    ...Object.entries(filters).map(([name, filter]) =>
      (filter as AppFilter<unknown>).write(values[name])
    )
  );
}
export function targetAvailable(
  target: object,
  displayedInput: unknown,
  owner: object | undefined,
  scope: FilterScope
): boolean {
  const definition = targets.get(target);
  assertAuthoring(
    definition && definition.owner === owner,
    'Exploration targets must belong to the dataset view.'
  );
  return displaysScope(
    definition.filters,
    displayedInput,
    scope,
    definition.key
  );
}
/** Whether the displayed data answers the scope's filters, so its rows can change them.
 * Other display choices do not matter, except the one a breakdown target names. */
function displaysScope(
  filters: FilterCollection,
  displayedInput: unknown,
  scope: FilterScope,
  breakdown?: string
): boolean {
  const applied = appliedValues(filters, scope);
  return Object.entries(filters).every(([key, filter]) => {
    if (filter.presentation?.group === 'display' && key !== breakdown)
      return true;
    const shown = (displayedInput as Record<string, unknown>)[key];
    if (filter.kind === 'dateTimeRange')
      return (
        !!shown &&
        filter.same(
          applied[key] as never,
          (shown as DateTimeRangeRequest).selection
        )
      );
    return (filter as AppFilter<unknown>).same(applied[key], shown);
  });
}
/** Apply an explicit scope patch and optional chart choice in one history entry. */
export function applyFilter(
  scope: FilterScope,
  target: object,
  patch: Record<string, unknown>,
  breakdown?: { target: BreakdownTarget<string>; value: string }
) {
  const definition = targets.get(target);
  invariant(definition, 'Callers check targetAvailable first.');
  for (const [key, value] of Object.entries(patch)) {
    const filter = definition.filters[key];
    assertAuthoring(
      filter && filter.presentation?.group !== 'display' && filter.valid(value),
      'Filter actions can only update scope filters.'
    );
  }
  if (breakdown) {
    const choice = breakdownDefinition(breakdown.target);
    const filter = choice.filters[choice.key];
    assertAuthoring(
      filter && filter.valid(breakdown.value),
      'Invalid breakdown.'
    );
    patch = { ...patch, [choice.key]: breakdown.value };
  }
  scope.narrow(
    searchChanges(definition.filters, {
      ...appliedValues(definition.filters, scope),
      ...patch,
    })
  );
}
/** Narrow a view's date filter to an absolute range, keeping its comparison, in
 * one history entry. Returns false when the filter rejects the range. */
export function applyPeriod(
  scope: FilterScope,
  filters: FilterCollection,
  key: string,
  range: { start: Date; end: Date }
): boolean {
  const values = appliedValues(filters, scope);
  const current = values[key] as DateTimeRangeSelection | undefined;
  const next: DateTimeRangeSelection = {
    range: { from: range.start, to: range.end },
    ...(current?.comparison && { comparison: current.comparison }),
  };
  if (!filters[key]?.valid(next)) return false;
  scope.narrow(searchChanges(filters, { ...values, [key]: next }));
  return true;
}
export function breakdownState(
  target: BreakdownTarget<string>,
  owner: object | undefined,
  scope: FilterScope
) {
  const { filters, key, ...definition } = breakdownDefinition(target);
  assertAuthoring(
    definition.owner === owner,
    'Breakdown targets must belong to the dataset view.'
  );
  const filter = filters[key] as ChoiceFilter;
  return {
    label: filter.label ?? 'Break down by',
    options: filter.options,
    value: appliedValues(filters, scope)[key] as string,
    set(id: string) {
      // Other filters may have changed since this rendered.
      scope.write(
        searchChanges(filters, { ...appliedValues(filters, scope), [key]: id }),
        'push'
      );
    },
  };
}

/** A dataset column that names the filter its values narrow. */
export type FilterColumn<Row> = {
  filter: string;
  value: (row: Row) => unknown;
};
/** Narrowing a scope to one member of a filter, which the reader knows by name. */
export type Drill = { id: string; member: string; onSelect: () => void };

/** One drill for each of a row's columns that names a filter. A row that would change
 * nothing, or whose value the filter rejects, offers none. */
export function rowDrills<Row>(
  row: Row,
  columns: readonly FilterColumn<Row>[],
  filters: FilterCollection,
  displayedInput: unknown,
  scope: FilterScope
): Drill[] {
  if (!columns.length || !displaysScope(filters, displayedInput, scope))
    return [];
  return columns.flatMap(({ filter: name, value }): Drill[] => {
    const definition = filters[name];
    if (!definition) return [];
    const filter = definition as AppFilter<unknown>;
    const member = value(row);
    const selection = memberSelection(definition, member);
    if (
      selection === undefined ||
      !filter.valid(selection) ||
      filter.same(filter.read(scope.params()), selection)
    )
      return [];
    return [
      {
        id: `$drill-${name}`,
        member: memberLabel(definition, member),
        onSelect: () => scope.narrow(filter.write(selection)),
      },
    ];
  });
}

/** How a filter names one of its members, such as "France" for `FR`. */
export function memberLabel(
  filter: FilterCollection[string],
  value: unknown
): string {
  if (filter.kind === 'dateTimeRange')
    return typeof value === 'string' ? formatDate(value) : text(value);
  const described = filter as AppFilter<unknown>;
  const selection = memberSelection(filter, value);
  return (
    (selection !== undefined && described.valid(selection)
      ? described.describe?.(selection)
      : undefined) ?? text(value)
  );
}

/** A row's value as text, such as a name or a number. */
export function text(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number'
    ? String(value)
    : 'None';
}

/** Whether a filter keeps a single member, so a breakdown by it has one row left. */
export function keepsOneMember(
  filter: FilterCollection[string],
  params: URLSearchParams,
  reference?: Date
): boolean {
  switch (filter.kind) {
    case 'dimension': {
      const value = filter.read(params);
      return value.kind === 'include' && value.members.length === 1;
    }
    case 'multiChoice':
      return filter.read(params).length === 1;
    case 'choice': {
      const value = filter.read(params);
      return filter.clearValue !== undefined && value !== filter.clearValue;
    }
    case 'dateTimeRange': {
      const { from, to } = filter.policy.resolve(
        filter.read(params).range,
        reference
      );
      return to.getTime() - from.getTime() <= 86_400_000;
    }
    default:
      return false;
  }
}

/** The filter value that keeps only one member: a dimension's or choice's value, or the
 * calendar day of a date column. */
function memberSelection(
  filter: FilterCollection[string],
  value: unknown
): unknown {
  switch (filter.kind) {
    case 'dimension':
      return {
        kind: 'include',
        members: [
          value === null || value === undefined
            ? { kind: 'missing' }
            : { kind: 'value', value },
        ],
      };
    case 'choice':
      return value;
    case 'multiChoice':
      return [String(value)];
    case 'dateTimeRange': {
      const range = typeof value === 'string' && dayRange(value);
      if (!range) return undefined;
      // A day is only unusual next to the same weekday.
      const compared = [
        { range, comparison: 'week' as const },
        { range, comparison: 'previous' as const },
      ];
      return compared.find(selection => filter.valid(selection)) ?? { range };
    }
    default:
      return undefined;
  }
}

/** Absolute bounds hold wall-clock fields as UTC, so a day needs no time zone. */
function dayRange(value: string) {
  try {
    const day = parseDate(value);
    return { from: day.toDate('UTC'), to: day.add({ days: 1 }).toDate('UTC') };
  } catch {
    return undefined;
  }
}
