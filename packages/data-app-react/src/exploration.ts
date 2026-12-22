import type {
  DateTimeRangeRequest,
  DateTimeRangeSelection,
} from '@altertable/data-app/internal';
import type {
  AppFilter,
  FilterValues,
  FilterCollection,
} from '@altertable/data-app/internal';
import type { ChoiceFilter } from '@altertable/data-app/internal';
import { assertAuthoring, invariant } from '@altertable/data-app/internal';

import { searchParams, writeSearch } from './ui/search.ts';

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
/** Each filter's value in the current URL. */
export function appliedValues(
  filters: FilterCollection
): Record<string, unknown> {
  const params = searchParams();
  return Object.fromEntries(
    Object.entries(filters).map(([name, filter]) => [name, filter.read(params)])
  );
}
function commit(filters: FilterCollection, values: Record<string, unknown>) {
  const changes = Object.assign(
    {},
    ...Object.entries(filters).map(([name, filter]) =>
      (filter as AppFilter<unknown>).write(values[name])
    )
  );
  writeSearch(changes, 'push');
}
export function targetAvailable(
  target: object,
  displayedInput: unknown,
  owner: object | undefined
): boolean {
  const definition = targets.get(target);
  assertAuthoring(
    definition && definition.owner === owner,
    'Exploration targets must belong to the dataset view.'
  );
  const applied = appliedValues(definition.filters);
  return Object.entries(definition.filters).every(([key, filter]) => {
    if (filter.presentation?.group === 'display' && key !== definition.key)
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
  commit(definition.filters, {
    ...appliedValues(definition.filters),
    ...patch,
  });
}
/** Narrow a view's date filter to an absolute range, keeping its comparison, in
 * one history entry. Returns false when the filter rejects the range. */
export function applyPeriod(
  filters: FilterCollection,
  key: string,
  range: { start: Date; end: Date }
): boolean {
  const values = appliedValues(filters);
  const current = values[key] as DateTimeRangeSelection | undefined;
  const next: DateTimeRangeSelection = {
    range: { from: range.start, to: range.end },
    ...(current?.comparison && { comparison: current.comparison }),
  };
  if (!filters[key]?.valid(next)) return false;
  commit(filters, { ...values, [key]: next });
  return true;
}
export function breakdownState(
  target: BreakdownTarget<string>,
  owner: object | undefined
) {
  const { filters, key, ...definition } = breakdownDefinition(target);
  assertAuthoring(
    definition.owner === owner,
    'Breakdown targets must belong to the dataset view.'
  );
  const filter = filters[key] as ChoiceFilter;
  const values = appliedValues(filters);
  return {
    label: filter.label ?? 'Break down by',
    options: filter.options,
    value: values[key] as string,
    set(id: string) {
      commit(filters, { ...values, [key]: id });
    },
  };
}
