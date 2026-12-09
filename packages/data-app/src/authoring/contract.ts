/**
 * Shared operation contracts and input validation for browser and server.
 * @module @altertable/data-app/contract
 * @see https://github.com/altertable-ai/data-app/blob/main/docs/contract.md
 */

import type { FilterCollection } from '../core/app-filters.ts';
import {
  attachDimensionSelectors,
  validateSourceMembers,
} from '../core/dimension-source.ts';
import {
  defaultFilterInput,
  defineOperationFilters,
  parseFilterInput,
  type CheckedOperationFilters,
  type FilterInput,
} from '../core/operation-filters.ts';
import { isRecord } from '../core/record.ts';
export type {
  DateTimeRangeInput,
  DateTimeRangePolicy,
} from '../core/date-time-range-contract.ts';
import { assertAuthoring, assertInput } from '../core/invariant.ts';
import {
  MAX_QUERY_ROWS,
  snapshotQueries,
  resolveQueryParameters,
  decodeQueryResult,
  type QueryDefinitions,
  type CheckedQueries,
  type QueryInputParameters,
  type QueryRow,
  type IsUnion,
} from '../core/queries.ts';
export type {
  QueryDefinition,
  QueryDefinitions,
  QueryMaxAge,
  QueryParameters,
  QueryParameterValue,
  QueryParameter,
  QueryValueType,
  QueryField,
  QueryProjections,
  QueryRow,
} from '../core/queries.ts';
import type {
  QueryResult,
  DataOperation,
  HostedLakehouse,
  OperationContext,
} from '../core/operation-types.ts';
import { inputCheckLakehouse } from '../core/operation.ts';
export type {
  QueryResult,
  DisclosedQuery,
  DataOperation,
} from '../core/operation-types.ts';

export function parseTrue(value: unknown): true {
  assertInput(value === true, 'Expected a successful check.');

  return true;
}

export type ReportingPeriod =
  | { kind: 'rolling'; amount: number; unit: 'hour' | 'day'; end: string }
  | { kind: 'calendar'; start: string; end: string; timeZone: string };

/** Accepts numeric strings from DuckDB; rejects negative, fractional, and unsafe integers. */
export function parseCount(value: unknown): number {
  const number =
    typeof value === 'number' || typeof value === 'string'
      ? Number(value)
      : NaN;
  assertInput(
    Number.isSafeInteger(number) &&
      number >= 0 &&
      (typeof value !== 'string' || !!value.trim()),
    'Invalid count in query result.'
  );

  return number;
}

export function parseLabel(value: unknown, maxLength = 100): string {
  assertInput(
    typeof value === 'string' && !!value && value.length <= maxLength,
    'Invalid label in query result.'
  );

  return value;
}

export function defineQueryNames<const Names extends Record<string, string>>(
  names: Names
): Names {
  const values = Object.values(names);
  assertAuthoring(
    values.every(name => !!name.trim()) &&
      new Set(values).size === values.length,
    'Query names must be nonempty and unique.'
  );

  return names;
}

type RegisteredQueryParameters<
  Queries extends QueryDefinitions,
  Name extends keyof Queries,
> = QueryInputParameters<Queries[Name]['params']>;
type ExactQueryParameters<Expected, Params extends object> = Params &
  Expected &
  Record<Exclude<keyof Params, keyof Expected>, never> &
  (Params extends (...args: never[]) => unknown ? never : object);

type ParameterNames<
  Queries extends QueryDefinitions,
  Name extends keyof Queries,
> = Name extends keyof Queries
  ? keyof RegisteredQueryParameters<Queries, Name>
  : never;

/** Dynamic limits are checked at execution; known limits must be positive integers. */
type QueryLimit<Limit extends number> = number extends Limit
  ? number
  : `${Limit}` extends '0' | `-${string}`
    ? { readonly 'A query limit must be a positive integer.': never }
    : `${Limit}` extends `${bigint}`
      ? Limit
      : { readonly 'A query limit must be a positive integer.': never };

export type RegisteredQuery<Queries extends QueryDefinitions> = <
  Name extends keyof Queries & string,
  const Params extends object = {},
  const Limit extends number = number,
>(
  name: Name &
    (true extends IsUnion<NoInfer<Name>>
      ? [ParameterNames<Queries, Name>] extends [never]
        ? unknown
        : never
      : unknown),
  params?: ExactQueryParameters<
    RegisteredQueryParameters<Queries, NoInfer<Name>>,
    Params
  >,
  options?: { limit?: Limit & QueryLimit<NoInfer<Limit>> }
) => Promise<QueryResult<QueryRow<Queries[Name]['projections']>>>;

type OperationRun<Input, Output, Queries extends QueryDefinitions> = (
  context: Pick<OperationContext, 'signal'> & {
    query: RegisteredQuery<NoInfer<Queries>>;
  },
  input: Input
) => Promise<Output>;
const DEFAULT_MAX_DURATION_MS = 15_000;
type ResolvedOperationPolicy = DataOperation<unknown, unknown>['policy'];
/** Limits for one operation. `maxQueryRows` caps each query. */
type OperationPolicy = Omit<ResolvedOperationPolicy, 'maxDurationMs'> & {
  /** @default 15000 */
  maxDurationMs?: number;
};

/** An operation that reads app filters. Its input has one field per filter, validated by
 * the filters themselves; views derive their filters, scope, and period from it. */
export type FilterOperationDefinition<
  Filters extends FilterCollection,
  Output,
  Queries extends QueryDefinitions,
> = {
  /** The filters `run` reads. Omit for an operation without inputs. */
  filters?: CheckedOperationFilters<Filters>;
  input?: never;
  checks?: never;
  policy: OperationPolicy;
  run: OperationRun<FilterInput<Filters>, Output, Queries>;
};

/** An operation with its own input, such as a detail destination's record id. It may
 * also read filters, such as the displayed scope it lists records for. */
export type InputOperationDefinition<
  Input,
  Output,
  Queries extends QueryDefinitions,
  Filters extends FilterCollection = {},
> = {
  /** Filters the operation reads beside its own input; they are parsed for it. */
  filters?: CheckedOperationFilters<Filters>;
  /** Parses the operation's own fields, without the filters. */
  input: (value: unknown) => Input;
  /** Representative valid own inputs; each must pass `input`. */
  checks: readonly [Input, ...Input[]];
  policy: OperationPolicy;
  run: OperationRun<WithFilterInput<Filters, Input>, Output, Queries>;
};

/** The full input of an operation with its own fields and optional filters. */
export type WithFilterInput<
  Filters extends FilterCollection,
  Input,
> = keyof Filters extends never ? Input : FilterInput<Filters> & Input;

export type DefinedOperation<
  Input,
  Output,
  Queries extends QueryDefinitions,
  Filters extends FilterCollection | undefined = undefined,
> = Omit<DataOperation<Input, Output>, 'filters'> & {
  queryNames: { readonly [Name in keyof Queries & string]: Name };
} & (Filters extends FilterCollection
    ? { readonly filters: Filters }
    : { readonly filters?: never });

export function defineOperation<
  Input,
  Output,
  const Queries extends QueryDefinitions,
  const Filters extends FilterCollection = {},
>(
  operation: InputOperationDefinition<Input, Output, Queries, Filters> & {
    queries: CheckedQueries<Queries>;
  }
): DefinedOperation<
  WithFilterInput<Filters, Input>,
  Output,
  Queries,
  keyof Filters extends never ? undefined : Filters
>;
export function defineOperation<
  const Queries extends QueryDefinitions,
  const Filters extends FilterCollection = {},
  Output = unknown,
>(
  operation: FilterOperationDefinition<Filters, Output, Queries> & {
    queries: CheckedQueries<Queries>;
  }
): DefinedOperation<FilterInput<Filters>, Output, Queries, Filters>;
export function defineOperation(
  operation: (
    | FilterOperationDefinition<FilterCollection, unknown, QueryDefinitions>
    | InputOperationDefinition<unknown, unknown, QueryDefinitions>
  ) & { queries: QueryDefinitions }
): unknown {
  const policy: ResolvedOperationPolicy = {
    ...operation.policy,
    maxDurationMs: operation.policy.maxDurationMs ?? DEFAULT_MAX_DURATION_MS,
  };
  assertAuthoring(
    Number.isInteger(policy.maxQueryRows) &&
      policy.maxQueryRows > 0 &&
      policy.maxQueryRows <= MAX_QUERY_ROWS &&
      Number.isInteger(policy.maxDurationMs) &&
      policy.maxDurationMs > 0 &&
      (policy.maxResponseBytes === undefined ||
        (Number.isInteger(policy.maxResponseBytes) &&
          policy.maxResponseBytes > 0)),
    `Each data operation needs positive row and duration limits, with at most ${MAX_QUERY_ROWS.toLocaleString('en-US')} rows.`
  );
  const contract = operationInputContract(operation);
  const queries = snapshotQueries(operation.queries);
  const queryNames = Object.fromEntries(
    Object.keys(queries).map(name => [name, name])
  );

  const defined: DataOperation<unknown, unknown> & {
    queryNames: Record<string, string>;
  } = {
    ...contract,
    policy,
    queries,
    queryNames,
    async run(context, input) {
      function queryFrom(lakehouse: HostedLakehouse) {
        return async (
          name: string,
          values: Record<
            string,
            | import('../core/queries.ts').QueryParameterValue
            | import('../core/date-time-range.ts').DateTimeRange
            | import('../core/dimension.ts').DimensionSelection
            | undefined
          > = {},
          options?: { limit?: number }
        ) => {
          const definition = Object.hasOwn(queries, name)
            ? queries[name]
            : undefined;
          assertAuthoring(definition, `Unknown query name: ${name}.`);
          const params = resolveQueryParameters(
            definition.params,
            values,
            context.queryParams ?? {}
          );
          const result = await lakehouse.queryAllById(name, {
            params,
            limit: options?.limit ?? policy.maxQueryRows,
            signal: context.signal,
          });
          return decodeQueryResult(result, definition.projections);
        };
      }
      const query = queryFrom(context.lakehouse);
      if (contract.filters)
        await validateSourceMembers(
          contract.filters,
          input,
          queryFrom(inputCheckLakehouse(context.lakehouse))
        );
      context.signal.throwIfAborted();
      return operation.run(
        { signal: context.signal, query: query as never },
        input as never
      );
    },
  };
  attachDimensionSelectors(defined, queries);
  return defined;
}

/** Filters parse themselves; an operation's own `input` parses only its other fields. */
function operationInputContract(
  operation:
    | FilterOperationDefinition<FilterCollection, unknown, QueryDefinitions>
    | InputOperationDefinition<unknown, unknown, QueryDefinitions>
): Pick<DataOperation<unknown, unknown>, 'input' | 'checks' | 'filters'> {
  const filters = defineOperationFilters(operation.filters ?? {});
  const defaults = defaultFilterInput(filters);
  if (!operation.input)
    return {
      filters,
      input: value => parseFilterInput(filters, value),
      checks: [defaults],
    };
  const parseOwn = operation.input;
  assertAuthoring(
    Array.isArray(operation.checks) && operation.checks.length > 0,
    'An operation with its own input needs check inputs.'
  );
  if (!Object.keys(filters).length) {
    for (const check of operation.checks) parseOwn(check);
    return { input: parseOwn, checks: operation.checks };
  }
  function input(value: unknown) {
    assertInput(isRecord(value), 'Expected operation input.');
    const own: Record<string, unknown> = {};
    const selected: Record<string, unknown> = {};
    for (const [name, field] of Object.entries(value))
      (Object.hasOwn(filters, name) ? selected : own)[name] = field;
    const parsed = parseOwn(own);
    // The app's parser broke its own contract, whatever the request sent.
    assertAuthoring(
      isRecord(parsed),
      'Operation input must parse to an object.'
    );
    for (const name of Object.keys(parsed))
      assertAuthoring(
        !Object.hasOwn(filters, name),
        `Input field ${name} is also a filter; the filter parses it.`
      );
    return { ...parseFilterInput(filters, selected), ...parsed };
  }
  const checks = operation.checks.map(check => ({
    ...defaults,
    ...(check as object),
  })) as unknown as readonly [unknown, ...unknown[]];
  for (const check of checks) input(check);
  return { filters, input, checks };
}

/** The built-in connection operation shares one contract with setup clients. */
export type ConnectionOperation = Omit<
  DataOperation<Record<string, never>, true>,
  'filters'
> & {
  readonly filters: {};
  queryNames: { readonly connection: 'connection' };
};

/** A connectivity probe uses the app's registered connection query. */
export function connectionCheck<
  const Queries extends QueryDefinitions & {
    connection: QueryDefinitions[string];
  },
>(queries: CheckedQueries<Queries>): ConnectionOperation {
  const connection: QueryDefinitions[string] = queries.connection;
  return defineOperation({
    queries: { connection } as CheckedQueries<{
      connection: QueryDefinitions[string];
    }>,
    policy: { maxQueryRows: 1 },
    async run({ query }): Promise<true> {
      await query('connection');
      return true;
    },
  });
}

export {
  dimensionFilter,
  parseDimensionSelection,
  parseFacetOptions,
  dimensionPredicate,
} from '../core/dimension.ts';
export type {
  DimensionSelection,
  DimensionMember,
  DimensionOption,
  DimensionFilter,
  DimensionFilterOptions,
} from '../core/dimension.ts';

export {
  numberFilter,
  booleanFilter,
  parseNumberSelection,
  parseBooleanSelection,
} from '../core/filters.ts';
export type {
  NumberSelection,
  NumberOperator,
  NumberFilter,
  BooleanSelection,
  BooleanFilter,
} from '../core/filters.ts';

export {
  searchFilter,
  choiceFilter,
  displayChoice,
  multiChoiceFilter,
} from '../core/app-filters.ts';
export type {
  AppFilter,
  FilterValues,
  SearchFilter,
  ChoiceFilter,
  ChoiceOption,
  MultiChoiceFilter,
  FilterCollection,
  FilterPresentation,
} from '../core/app-filters.ts';
export { facetFilter } from '../core/facet-filter.ts';
export type { FacetFilter } from '../core/facets.ts';
export type { FilterInput } from '../core/operation-filters.ts';

export {
  dateTimeRangeFilter,
  queryDateTimeRangeParams,
  dateTimeRangePresets,
  type DateTimeRangePreset,
  type DateTimeRangeFilter,
  type DateTimeRangeFilterOptions,
  type DateTimeRangeComparison,
  type DateTimeRangeSelection,
} from '../core/date-time-filter.ts';
export {
  parseDateTimeRange,
  serializeDateTimeRange,
  resolveDateTimeRange,
  formatDateTimeRange,
  formatDateTimeBound,
  parseDateTimeBound,
} from '../core/date-time-range-value.ts';
export type {
  DateTimeRange,
  ResolvedDateTimeRange,
  AbsoluteOrRelativeDateTime,
  RelativeDateTime,
} from '../core/date-time-range.ts';

export {
  dateTimeRangeSql,
  resolvedDateTimeRangeParams,
} from '../core/date-time-range-sql.ts';
