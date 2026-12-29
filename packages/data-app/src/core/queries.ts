import {
  parseDateTimeRange,
  serializeDateTimeRange,
} from './date-time-range-value.ts';
import type { DateTimeRange } from './date-time-range.ts';
import type { DimensionSelection } from './dimension.ts';
import { assertAuthoring } from './invariant.ts';
import type {
  HostedLakehouse,
  OperationContext,
  QueryResult,
} from './operation-types.ts';
import { unsupportedParameterReference } from './parameter-sql.ts';
import { isRecord } from './record.ts';

export const MAX_QUERY_ROWS = 10_000;
/** How long an operation or a dimension source may run unless it sets its own limit. */
export const DEFAULT_MAX_DURATION_MS = 60_000;
export const REGISTERED_QUERY_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/i;

const QUERY_CAST_ERROR = '##ERROR##';

type QueryValues = {
  string: string;
  number: number;
  boolean: boolean;
  null: null;
};
/** Primitive values after decoding, independent of SQL storage types. */
export type QueryValueType = keyof QueryValues;
export type QueryField = { type: QueryValueType; nullable?: boolean };
export type QueryProjections = Readonly<Record<string, QueryField>>;
type QueryValue<Field extends QueryField> =
  | QueryValues[Field['type']]
  | (Field extends { nullable: true } ? null : never);
export type QueryRow<Projections extends QueryProjections> = {
  -readonly [Name in keyof Projections]: QueryValue<Projections[Name]>;
};

export type QueryParameterValue = string | number | boolean | null;
/** Typed scalar, datetime-range, or dimension parameters with optional fallback values.
 * Structured values bind as JSON; statements use DuckDB SQL to read their fields. */
export type QueryParameter =
  | {
      /** A dimension filter's `DimensionSelection`, bound as validated JSON. */
      type: 'dimension';
      valueType: 'string' | 'number';
      nullable?: false;
      defaultValue?: never;
    }
  | {
      type: 'dateTimeRange';
      nullable?: false;
      /** Absolute defaults may use canonical UTC ISO strings (including milliseconds) for static manifests. Snapshots hydrate them into Dates. */
      defaultValue?: {
        [Bound in keyof DateTimeRange]: DateTimeRange[Bound] | string;
      };
    }
  | {
      [Type in QueryValueType]:
        | { type: Type; nullable?: false; defaultValue?: QueryValues[Type] }
        | {
            type: Type;
            nullable: true;
            defaultValue?: QueryValues[Type] | null;
          };
    }[QueryValueType];

/** Callers may omit values supplied by host context or declaration defaults. */
export type QueryInputParameters<
  Params extends Readonly<Record<string, QueryParameter>>,
> = {
  [Name in keyof Params]?: Params[Name] extends { type: 'dateTimeRange' }
    ? DateTimeRange
    : Params[Name] extends { type: 'dimension'; valueType: 'number' }
      ? DimensionSelection<number>
      : Params[Name] extends { type: 'dimension' }
        ? DimensionSelection<string>
        : Params[Name] extends QueryField
          ? QueryValue<Params[Name]>
          : never;
};
type Digit = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';
type PositiveDigit = Exclude<Digit, '0'>;
/** 1 to 59 minutes, 1 to 23 hours, or one day, such as `'15m'` or `'6h'`. */
export type QueryMaxAge =
  | `${PositiveDigit | `${'1' | '2' | '3' | '4' | '5'}${Digit}`}m`
  | `${PositiveDigit | `1${Digit}` | `2${'0' | '1' | '2' | '3'}`}h`
  | '1d';
export type QueryDefinition = {
  statement: string;
  /** Required, even when empty: use `{}` when the SQL has no parameters. */
  params: Readonly<Record<string, QueryParameter>>;
  projections: QueryProjections;
  /** How old a result may be when the host serves it from its cache, such as `'15m'`
   * for data loaded every 15 minutes. Omit it to use the host's default. */
  maxAge?: QueryMaxAge;
};
export type QueryDefinitions = Readonly<Record<string, QueryDefinition>>;
export type IsUnion<Value, Whole = Value> = Value extends Whole
  ? [Whole] extends [Value]
    ? false
    : true
  : never;
export type KnownRecord<RecordType> = string extends keyof RecordType
  ? never
  : Exclude<keyof RecordType, string> extends never
    ? true extends IsUnion<RecordType>
      ? never
      : RecordType
    : never;
type CheckedField<Field extends { type: string; nullable?: boolean }> =
  true extends IsUnion<Field>
    ? never
    : true extends IsUnion<Field['type']>
      ? never
      : 'nullable' extends keyof Field
        ? Field extends { nullable: infer Nullable }
          ? boolean extends Nullable
            ? never
            : Field
          : never
        : Field;

type CheckedParameters<
  Params extends Readonly<Record<string, QueryParameter>>,
> = KnownRecord<Params> & {
  [Name in keyof Params]: CheckedField<Params[Name]> &
    ('defaultValue' extends keyof Params[Name]
      ? undefined extends Params[Name]['defaultValue']
        ? never
        : Params[Name]
      : Params[Name]);
};

type CheckedProjections<Projections extends QueryProjections> =
  KnownRecord<Projections> &
    (keyof Projections extends never
      ? {
          readonly 'Declare at least one projection: one per column the SQL returns.': never;
        }
      : '' extends keyof Projections
        ? never
        : { [Name in keyof Projections]: CheckedField<Projections[Name]> });

type CheckedQuery<Query extends QueryDefinition> =
  KnownRecord<Query> extends never
    ? never
    : {
        statement: Query['statement'] extends '' ? never : Query['statement'];
        params: CheckedParameters<Query['params']>;
        projections: CheckedProjections<Query['projections']>;
        maxAge?: QueryMaxAge;
      };

declare const literalNames: unique symbol;

/** A malformed query widens the registry's names to `string`. Rejecting that without
 * a top-level `never` lets TypeScript report the invalid query or field. */
type CheckedRegistry<Queries extends QueryDefinitions> =
  string extends keyof Queries
    ? { readonly [literalNames]: true }
    : KnownRecord<Queries> &
        ('' extends keyof Queries ? never : unknown) & {
          [Name in keyof Queries]: CheckedQuery<Queries[Name]>;
        };

/** Author declarations preserve finite names, fixed types, and one parameter map. */
export type CheckedQueries<Queries extends QueryDefinitions> = Queries &
  CheckedRegistry<Queries>;
type FrozenField<Field extends { type: string; nullable?: boolean }> =
  Field extends { type: 'dimension' }
    ? Readonly<Field>
    : Field extends { type: 'dateTimeRange' }
      ? Readonly<{
          [Key in keyof Field]: Key extends 'defaultValue'
            ? DateTimeRange
            : Field[Key];
        }>
      : Field extends unknown
        ? Readonly<Field>
        : never;
export type QuerySnapshot<Queries extends QueryDefinitions> = {
  readonly [Name in keyof Queries]: {
    readonly statement: Queries[Name]['statement'];
    readonly params: {
      readonly [Param in keyof Queries[Name]['params']]: FrozenField<
        Queries[Name]['params'][Param]
      >;
    };
    readonly projections: {
      readonly [Field in keyof Queries[Name]['projections']]: FrozenField<
        Queries[Name]['projections'][Field]
      >;
    };
    readonly maxAge?: QueryMaxAge;
  };
};

/** Parameters are scalar SQL values, never identifiers or SQL fragments. */
export type QueryParameters = Readonly<Record<string, QueryParameterValue>>;

/** Bind a selection as JSON the expanded predicate reads: kind, listed values, and
 * whether missing values are listed. */
function serializeSelection(
  key: string,
  valueType: 'string' | 'number',
  value: unknown
): string {
  const parsed: unknown = typeof value === 'string' ? JSON.parse(value) : value;
  const members = isRecord(parsed) ? parsed.members : undefined;
  const valid =
    isRecord(parsed) &&
    (parsed.kind === 'all' ||
      ((parsed.kind === 'include' || parsed.kind === 'exclude') &&
        Array.isArray(members) &&
        members.length > 0 &&
        members.every(
          member =>
            isRecord(member) &&
            (member.kind === 'missing' ||
              (member.kind === 'value' &&
                (valueType === 'number'
                  ? typeof member.value === 'number' &&
                    Number.isFinite(member.value)
                  : typeof member.value === 'string')))
        )));
  if (!valid)
    throw new Error(
      `Parameter ${key} is not a ${valueType} dimension selection.`
    );
  const selection = parsed as DimensionSelection;
  if (selection.kind === 'all') return JSON.stringify({ kind: 'all' });
  return JSON.stringify({
    kind: selection.kind,
    values: selection.members.flatMap(member =>
      member.kind === 'value' ? [member.value] : []
    ),
    missing: selection.members.some(member => member.kind === 'missing'),
  });
}

function isQueryParameterValue(value: unknown): value is QueryParameterValue {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  );
}

export function isQueryParameters(value: unknown): value is QueryParameters {
  return isRecord(value) && Object.values(value).every(isQueryParameterValue);
}

const maxAgeUnits = { m: 60_000, h: 3_600_000, d: 86_400_000 } as const;

/** A declared maxAge in milliseconds. */
export function maxAgeMilliseconds(maxAge: QueryMaxAge): number {
  const [, amount, unit] = /^([1-9]\d*)([mhd])$/.exec(maxAge) ?? [];
  return Number(amount) * maxAgeUnits[unit as keyof typeof maxAgeUnits];
}

/** How far page loads round relative date ranges down so they share cached results:
 * the shortest maxAge, at most an hour, or 0 unless every query declares one. */
export function referenceStep(queries: QueryDefinitions): number {
  const maxAges: number[] = [];
  for (const { maxAge } of Object.values(queries)) {
    if (maxAge === undefined) return 0;
    maxAges.push(maxAgeMilliseconds(maxAge));
  }
  return maxAges.length ? Math.min(...maxAges, maxAgeUnits.h) : 0;
}

function snapshotField<Field extends QueryField>(
  field: Field
): Readonly<Field> {
  // Declarations from plain JavaScript can carry any field shape.
  const candidate: unknown = field;
  assertAuthoring(
    isRecord(candidate) &&
      (candidate.type === 'string' ||
        candidate.type === 'number' ||
        candidate.type === 'boolean' ||
        candidate.type === 'null') &&
      (candidate.nullable === undefined ||
        typeof candidate.nullable === 'boolean'),
    'Query fields need a supported type and a boolean nullable flag.'
  );
  return Object.freeze({ ...field });
}

/** Snapshot the query's SQL, parameter defaults, and decoded result contract. */
export function snapshotQueries<const Queries extends QueryDefinitions>(
  definitions: Queries
): QuerySnapshot<Queries> {
  return Object.freeze(
    Object.fromEntries(
      Object.entries(definitions).map(([name, query]) => {
        assertAuthoring(
          REGISTERED_QUERY_ID_PATTERN.test(name),
          `Invalid query name ${name}. Use 1–64 letters, digits, underscores, or hyphens, starting with a letter or digit.`
        );
        assertAuthoring(
          !!query.statement.trim(),
          'Queries need a SQL statement.'
        );
        const unsupported = unsupportedParameterReference(query.statement);
        assertAuthoring(
          !unsupported,
          `Query ${name} uses SDK-only SQL syntax ${unsupported}. Write DuckDB SQL with bound parameters instead.`
        );
        const params = Object.freeze(
          Object.fromEntries(
            Object.entries(query.params).map(([key, declaration]) => {
              if (
                declaration.type === 'dateTimeRange' ||
                declaration.type === 'dimension'
              )
                assertAuthoring(
                  /^[A-Za-z_][A-Za-z0-9_]*$/.test(key) &&
                    (declaration as { nullable?: boolean }).nullable !== true,
                  'Range and dimension parameters require a SQL parameter name and cannot be nullable.'
                );
              if (declaration.type === 'dimension') {
                // Declarations from plain JavaScript can carry any valueType.
                const valueType: unknown = declaration.valueType;
                assertAuthoring(
                  (valueType === 'string' || valueType === 'number') &&
                    !Object.hasOwn(declaration, 'defaultValue'),
                  `Dimension parameter ${key} in query ${name} needs a string or number valueType and no default.`
                );
                return [key, Object.freeze({ ...declaration })];
              }
              if (declaration.type === 'dateTimeRange') {
                if (!Object.hasOwn(declaration, 'defaultValue'))
                  return [key, Object.freeze({ ...declaration })];
                return [
                  key,
                  Object.freeze({
                    ...declaration,
                    defaultValue: parseDateTimeRange(declaration.defaultValue),
                  }),
                ];
              }
              assertAuthoring(
                !Object.hasOwn(declaration, 'defaultValue') ||
                  isQueryParameterValue(declaration.defaultValue),
                `Invalid default for parameter ${key} in query ${name}.`
              );
              return [key, snapshotField(declaration)];
            })
          )
        );
        const projectionEntries = Object.entries(query.projections);
        assertAuthoring(
          projectionEntries.length > 0 &&
            projectionEntries.every(([alias]) => !!alias.trim()),
          'Queries need at least one named projection.'
        );
        return [
          name,
          Object.freeze({
            statement: query.statement,
            params,
            projections: Object.freeze(
              Object.fromEntries(
                projectionEntries.map(([alias, field]) => [
                  alias,
                  snapshotField(field),
                ])
              )
            ),
            ...(query.maxAge === undefined ? {} : { maxAge: query.maxAge }),
          }),
        ];
      })
    )
  ) as QuerySnapshot<Queries>;
}

/** Decode each returned cell once, matching aliases independently of result order. */
function decodeQueryResult<Projections extends QueryProjections>(
  /** The lakehouse adapter's response, untrusted until decoded here. */
  result: unknown,
  projections: Projections
): QueryResult<QueryRow<Projections>> {
  const {
    columns,
    rows: resultRows,
    queryId,
    cachedAt,
  } = isRecord(result) ? result : {};
  if (
    !Array.isArray(columns) ||
    !Array.isArray(resultRows) ||
    (queryId !== undefined && typeof queryId !== 'string') ||
    (cachedAt !== undefined && typeof cachedAt !== 'string')
  ) {
    throw new Error('Query result must contain columns and rows.');
  }
  const returnedColumns = Array.from(columns, column => {
    if (
      !isRecord(column) ||
      typeof column.name !== 'string' ||
      (column.type !== undefined && typeof column.type !== 'string')
    ) {
      throw new Error(
        'Query result columns must have names and optional type strings.'
      );
    }
    return {
      name: column.name,
      ...(column.type === undefined ? {} : { type: column.type }),
    };
  });
  const names = returnedColumns.map(column => column.name);
  const rows = Array.from(resultRows, row => {
    if (!Array.isArray(row) || row.length !== names.length) {
      throw new Error('Query result row has the wrong width.');
    }
    return Object.fromEntries(
      names.map((name, index) => [
        name,
        castQueryCell(row[index], projections[name]),
      ])
    ) as QueryRow<Projections>;
  });
  return {
    columns: returnedColumns,
    rows,
    ...(queryId === undefined ? {} : { queryId }),
    ...(cachedAt === undefined ? {} : { cachedAt }),
  };
}

function castQueryCell(
  value: unknown,
  field: QueryField | undefined
): string | number | boolean | null {
  if (field === undefined) {
    if (
      typeof value === 'string' ||
      typeof value === 'boolean' ||
      typeof value === 'number'
    )
      return value;
    if (value === null) return null;
    return JSON.stringify(value);
  }

  if (value === null && field.nullable !== false) return null;

  switch (field.type) {
    case 'string':
      return String(value);
    case 'number': {
      const number = Number(value);
      return Number.isFinite(number) ? number : QUERY_CAST_ERROR;
    }
    case 'boolean':
      return Boolean(value);
    case 'null':
      return null;
  }
}

/** Values come from the caller, then declared defaults. `context` holds the
 * deprecated `queryParams`, which callers cannot override. */
export function resolveQueryParameters(
  declarations: Readonly<Record<string, QueryParameter>>,
  values: Readonly<
    Record<
      string,
      QueryParameterValue | DateTimeRange | DimensionSelection | undefined
    >
  >,
  context: QueryParameters
): QueryParameters {
  // Operations written in plain JavaScript can pass anything here.
  const supplied: unknown = values;
  if (!isRecord(supplied))
    throw new Error('Supply query parameter values as an object.');
  for (const key of Object.keys(values)) {
    if (!Object.hasOwn(declarations, key))
      throw new Error(`Unknown parameter ${key}.`);
    if (Object.hasOwn(context, key))
      throw new Error(`Cannot override context parameter ${key}.`);
  }
  return Object.fromEntries(
    Object.entries(declarations).map(([key, declaration]) => {
      const value = Object.hasOwn(context, key)
        ? context[key]
        : Object.hasOwn(values, key) && values[key] !== undefined
          ? values[key]
          : declaration.defaultValue;
      if (value === undefined) throw new Error(`Missing parameter ${key}.`);
      if (declaration.type === 'dimension')
        return [key, serializeSelection(key, declaration.valueType, value)];
      if (declaration.type === 'dateTimeRange')
        return [
          key,
          serializeDateTimeRange(
            typeof value === 'string' ? JSON.parse(value) : value
          ),
        ];
      const nullable =
        declaration.type === 'null' || declaration.nullable === true;
      if (
        !(value === null
          ? nullable
          : typeof value === declaration.type && isQueryParameterValue(value))
      )
        throw new Error(`Parameter ${key} does not match ${declaration.type}.`);
      return [key, value as QueryParameterValue];
    })
  );
}

/** Runs a registered query by ID, and decodes its rows to its projections. */
export async function runRegisteredQuery(
  lakehouse: HostedLakehouse,
  name: string,
  definition: QueryDefinitions[string],
  values: Parameters<typeof resolveQueryParameters>[1],
  {
    limit,
    signal,
    queryParams = {},
  }: Pick<OperationContext, 'signal' | 'queryParams'> & { limit: number }
) {
  const result = await lakehouse.queryAllById(name, {
    params: resolveQueryParameters(definition.params, values, queryParams),
    limit,
    signal,
  });
  return decodeQueryResult(result, definition.projections);
}
