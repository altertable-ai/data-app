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
  key?: string;
};
type BreakdownDefinition = TargetDefinition & { key: string };
const targets = new WeakMap<object, TargetDefinition>();
const breakdowns = new WeakMap<object, BreakdownDefinition>();
export function createFilterTarget<Collection extends FilterCollection>(
  definition: TargetDefinition
): FilterTarget<FilterPatch<Collection>> {
  const target = new FilterTarget<FilterPatch<Collection>>();
  targets.set(target, definition);
  return target;
}
export function createBreakdownTarget<Value extends string>(
  definition: TargetDefinition
): BreakdownTarget<Value> {
  const { key } = definition;
  const filter = key === undefined ? undefined : definition.filters[key];
  assertAuthoring(
    key !== undefined &&
      filter?.kind === 'choice' &&
      filter.presentation?.group === 'display',
    'Choose a displayChoice() filter.'
  );
  const target = new BreakdownTarget<Value>();
  const breakdown = { ...definition, key };
  targets.set(target, breakdown);
  breakdowns.set(target, breakdown);
  return target;
}
function breakdownDefinition(target: BreakdownTarget<string>) {
  const definition = breakdowns.get(target);
  invariant(definition, 'Breakdown targets come from defineBreakdown.');
  return definition;
}
function readInput(key: string, input: unknown) {
  return (input as Record<string, unknown>)[key];
}
function appliedValues(definition: TargetDefinition) {
  const params = searchParams();
  return Object.fromEntries(
    Object.entries(definition.filters).map(([name, filter]) => [
      name,
      filter.read(params),
    ])
  );
}
function commit(definition: TargetDefinition, values: Record<string, unknown>) {
  const changes = Object.assign(
    {},
    ...Object.entries(definition.filters).map(([name, filter]) =>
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
  const applied = appliedValues(definition);
  return Object.entries(definition.filters).every(([key, filter]) => {
    if (filter.presentation?.group === 'display') {
      if (!(target instanceof BreakdownTarget && key === definition.key))
        return true;
    }
    const shown = readInput(key, displayedInput);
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
  const values = appliedValues(definition);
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
  commit(definition, { ...values, ...patch });
}
/** Narrow a view's date filter to an absolute range, keeping its comparison, in
 * one history entry. Returns false when the filter rejects the range. */
export function applyPeriod(
  owner: object,
  filters: FilterCollection,
  key: string,
  range: { start: Date; end: Date }
): boolean {
  const definition = { owner, filters };
  const values = appliedValues(definition);
  const current = values[key] as DateTimeRangeSelection | undefined;
  const next: DateTimeRangeSelection = {
    range: { from: range.start, to: range.end },
    ...(current?.comparison && { comparison: current.comparison }),
  };
  if (!filters[key]?.valid(next)) return false;
  commit(definition, { ...values, [key]: next });
  return true;
}
export function breakdownState(
  target: BreakdownTarget<string>,
  owner: object | undefined,
  input?: unknown
) {
  const definition = breakdownDefinition(target);
  assertAuthoring(
    definition.owner === owner,
    'Breakdown targets must belong to the dataset view.'
  );
  const filter = definition.filters[definition.key] as ChoiceFilter;
  const values = appliedValues(definition);
  const value = (
    input === undefined
      ? values[definition.key]
      : readInput(definition.key, input)
  ) as string;
  return {
    filter,
    value,
    options: filter.options,
    set(id: string) {
      commit(definition, { ...values, [definition.key]: id });
    },
  };
}
