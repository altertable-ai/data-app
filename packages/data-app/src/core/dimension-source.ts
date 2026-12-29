import type { FilterCollection } from './app-filters.ts';
import {
  createDimensionFilter,
  parseFacetOptions,
  type DimensionSettings,
  type DimensionSelectionFilter,
  type DimensionValue,
  type DimensionSelection,
} from './dimension.ts';
import { assertAuthoring, assertInput, invariant } from './invariant.ts';
import type {
  DataOperation,
  DataOperations,
  QueryResult,
} from './operation-types.ts';
import {
  DEFAULT_MAX_DURATION_MS,
  runRegisteredQuery,
  type QueryDefinitions,
  type QueryParameters,
} from './queries.ts';
import { isRecord } from './record.ts';

type Source = {
  readonly operation: string;
  readonly query: string;
  readonly queries: QueryDefinitions;
  readonly maxDurationMs: number;
};
export const dimensionSource = Symbol('data-app.dimensionSource');
export type SourceDimensionFilter<Value extends DimensionValue> =
  DimensionSelectionFilter<Value> & {
    readonly optionsSource: 'query';
    readonly [dimensionSource]: Source;
  };
const selectorsKey = Symbol.for('@altertable/data-app/dimension-selectors');
const ownerKey = Symbol.for('@altertable/data-app/dimension-selector-owner');
const invalidMemberKey = Symbol.for(
  '@altertable/data-app/dimension-member-error'
);
type WithSelectors = {
  [selectorsKey]?: DataOperations;
  [ownerKey]?: object;
};
export class DimensionMembershipError extends Error {
  readonly [invalidMemberKey] = true;
  static override [Symbol.hasInstance](value: unknown): boolean {
    return (
      value instanceof Error &&
      (value as { [invalidMemberKey]?: unknown })[invalidMemberKey] === true
    );
  }
}

export type DimensionSourceConfig<Type extends 'string' | 'number'> =
  DimensionSettings & {
    allowMissing?: false;
    valueType: Type;
    source: {
      query: string;
      /** How long loading the options may take, up to 60 seconds.
       * @default 60000 */
      maxDurationMs?: number;
    };
  };
export type DimensionSourceQueryName<
  Queries extends QueryDefinitions,
  Type extends 'string' | 'number',
> = {
  [Name in keyof Queries & string]: Queries[Name] extends {
    params: { member: { type: Type; nullable: true } };
    projections: {
      value: { type: Type; nullable?: false };
      label: { type: 'string'; nullable?: false };
    };
  }
    ? 'count' extends keyof Queries[Name]['projections']
      ? Queries[Name]['projections']['count'] extends {
          type: 'number';
          nullable?: false;
        }
        ? Name
        : never
      : Name
    : never;
}[keyof Queries & string];
/** A query supplies independent options and exact member lookup; it declares a nullable `member` parameter. */
export function bindDimensionSource<const Type extends 'string' | 'number'>(
  config: DimensionSourceConfig<Type>,
  queries: QueryDefinitions
): SourceDimensionFilter<{ string: string; number: number }[Type]> {
  assertAuthoring(
    !config.allowMissing,
    'Source dimensions require concrete members.'
  );
  const query = queries[config.source.query];
  assertAuthoring(
    query && Object.hasOwn(query.params, 'member'),
    'Dimension sources must declare member.'
  );
  const member = query.params.member;
  const { value, label, count } = query.projections;
  assertAuthoring(
    member?.type === config.valueType &&
      member.nullable === true &&
      value?.type === config.valueType &&
      value.nullable !== true &&
      label?.type === 'string' &&
      label.nullable !== true &&
      (!count || (count.type === 'number' && count.nullable !== true)),
    'Dimension sources require a matching nullable member and concrete value, label, and count projections.'
  );
  const { maxDurationMs = DEFAULT_MAX_DURATION_MS } = config.source;
  assertAuthoring(
    Number.isInteger(maxDurationMs) && maxDurationMs > 0,
    'Dimension sources need a positive duration limit.'
  );
  return Object.assign(
    createDimensionFilter<{ string: string; number: number }[Type]>(
      {
        ...config,
        valueType: config.valueType as unknown as {
          string: string;
          number: number;
        }[Type] extends number
          ? 'number'
          : 'string',
        options: [],
      },
      true
    ),
    {
      optionsSource: 'query' as const,
      [dimensionSource]: Object.freeze({
        operation: `__dimension:${config.key}`,
        query: config.source.query,
        queries,
        maxDurationMs,
      }),
    }
  );
}

type Query = (
  name: string,
  params: QueryParameters,
  options: { limit: number }
) => Promise<QueryResult<Record<string, unknown>>>;
async function loadOptions<Value extends DimensionValue>(
  filter: SourceDimensionFilter<Value>,
  member: Value | null,
  query: Query
) {
  const result = await query(
    filter[dimensionSource].query,
    { member },
    { limit: member === null ? 200 : 2 }
  );
  const names = result.columns.map(column => column.name);
  assertInput(
    new Set(names).size === names.length &&
      names.includes('value') &&
      names.includes('label'),
    'Dimension source must return value and label.'
  );
  const options = parseFacetOptions(result.rows, filter);
  if (member !== null && (options.length !== 1 || options[0]?.value !== member))
    throw new DimensionMembershipError(`Invalid ${filter.label} member.`);
  return options;
}
const MAX_MEMBER_LOOKUPS = 6;

/** Source dimension selections must name members the source query returns. */
export async function validateSourceMembers(
  filters: FilterCollection,
  input: unknown,
  query: Query
) {
  // Every worker takes from one iterator, so a failure also stops the others.
  const lookups = selectedMembers(filters, input);
  async function check() {
    for (const { filter, member } of lookups)
      await loadOptions(filter, member, query);
  }
  await Promise.all(Array.from({ length: MAX_MEMBER_LOOKUPS }, check));
}

function* selectedMembers(filters: FilterCollection, input: unknown) {
  for (const [name, filter] of Object.entries(filters)) {
    if (filter.kind !== 'dimension' || !(dimensionSource in filter)) continue;
    const selection = (input as Record<string, DimensionSelection>)[name];
    invariant(selection, `Missing ${filter.label} selection.`);
    if (selection.kind === 'all') continue;
    for (const member of selection.members)
      if (member.kind === 'value') yield { filter, member: member.value };
  }
}
export function attachDimensionSelectors(
  operation: Pick<DataOperation<never, unknown>, 'filters'>,
  queries: QueryDefinitions
) {
  const selectors: DataOperations = {};
  for (const filter of Object.values(operation.filters ?? {})) {
    if (filter.kind !== 'dimension' || !(dimensionSource in filter)) continue;
    const source = filter[dimensionSource];
    const definition = queries[source.query];
    assertAuthoring(
      definition &&
        JSON.stringify(source.queries[source.query]) ===
          JSON.stringify(definition),
      'Dimension sources must belong to the operation query registry.'
    );
    const selector = {
      input(value: unknown) {
        assertInput(isRecord(value), 'Invalid dimension request.');
        const member = value.member;
        assertInput(
          member === null ||
            filter.valid({
              kind: 'include',
              members: [{ kind: 'value', value: member as DimensionValue }],
            }),
          'Invalid requested member.'
        );
        return { member: member as DimensionValue | null };
      },
      checks: [{ member: null }],
      policy: {
        maxDurationMs: source.maxDurationMs,
        maxQueryRows: 200,
        maxResponseBytes: 1000000,
      },
      queries: { [source.query]: definition },
      async run(context, input: { member: DimensionValue | null }) {
        return loadOptions(
          filter,
          input.member,
          // loadOptions only reads the source query, validated above.
          (name, params, { limit }) =>
            runRegisteredQuery(context.lakehouse, name, definition, params, {
              ...context,
              limit,
            })
        );
      },
    } as DataOperations[string];
    Object.defineProperty(selector, ownerKey, { value: filter });
    selectors[source.operation] = selector;
  }
  Object.defineProperty(operation, selectorsKey, { value: selectors });
}
export function withDimensionSelectors<Operations extends DataOperations>(
  operations: Operations
): Operations {
  const expanded: DataOperations = { ...operations };
  for (const operation of Object.values(operations))
    for (const [name, selector] of Object.entries(
      (operation as WithSelectors)[selectorsKey] ?? {}
    )) {
      assertAuthoring(
        !Object.hasOwn(operations, name),
        'Reserved dimension operation name.'
      );
      assertAuthoring(
        !expanded[name] ||
          (expanded[name] as WithSelectors)[ownerKey] ===
            (selector as WithSelectors)[ownerKey],
        'Dimension source keys must be unique across the app.'
      );
      expanded[name] ??= selector;
    }
  return expanded as Operations;
}
