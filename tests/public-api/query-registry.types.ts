import { defineDataApp } from '@altertable/data-app';
import type { OutputOf } from '@altertable/data-app/client';
import {
  defineOperation,
  connectionCheck,
  type QueryDefinitions,
  type HostedLakehouse,
} from '@altertable/data-app/contract';

import { compileOnly } from '@/tests/public-api/fixtures/compile-only';

const dataApp = defineDataApp({
  title: 'Typed queries',
  description: 'Verify named query and parameter contracts.',
  scope: { organization: 'demo', environment: 'test' },
  appearance: {},
  queries: {
    products: {
      projections: { value: { type: 'number' } } as const,
      statement: 'SELECT $limit',
      params: { limit: { type: 'number', defaultValue: 10 } },
    },
    ping: {
      projections: { value: { type: 'number' } } as const,
      statement: 'SELECT 1',
      params: {},
    },
    signUps: {
      projections: { value: { type: 'number' } } as const,
      statement: 'SELECT $days',
      params: { days: { type: 'number', defaultValue: 7 } },
    },
  },
});

const hosted: HostedLakehouse = {
  async queryAllById(_queryId, _options) {
    return { columns: [], rows: [] };
  },
};
compileOnly(hosted);

const invalidHosted: HostedLakehouse = {
  // @ts-expect-error Hosted adapters accept registered IDs, not SQL statements.
  async queryAll(_statement: string) {
    return { columns: [], rows: [] };
  },
};
compileOnly(invalidHosted);

const operation = dataApp.defineOperation({
  policy: { maxQueryRows: 10, maxDurationMs: 1000 },
  async run(context) {
    await context.query('ping');
    await context.query('ping', {});
    // @ts-expect-error Parameterless queries reject arbitrary parameter keys.
    await context.query('ping', { invented: [] });
    const extraParams = { invented: 1 };
    // @ts-expect-error Parameterless queries also reject keys from variables.
    await context.query('ping', extraParams);
    await context.query('products');
    // @ts-expect-error Parameter values must be a keyed object, not a callback.
    await context.query('products', () => {});
    // @ts-expect-error Parameterless queries reject callbacks too.
    await context.query('ping', () => {});
    interface ProductParams {
      limit: number;
    }
    const typedParams: ProductParams = { limit: 1 };
    await context.query('products', typedParams);
    const validParams = { limit: 1 };
    await context.query('products', validParams);
    const unexpectedParams = { limit: 1, invented: [] };
    // @ts-expect-error Declared queries reject extra keys carried through variables.
    await context.query('products', unexpectedParams);
    // @ts-expect-error Spreads must not bypass the selected parameter declaration.
    await context.query('products', { ...unexpectedParams });
    const scalarExtra = { limit: 1, invented: 2 };
    // @ts-expect-error Extra scalar parameters also remain undeclared.
    await context.query('products', scalarExtra);
    // @ts-expect-error Only dataApp's declared query names are accepted.
    await context.query('inventedQuery');
    await context.query('signUps', { days: 14 });
    // @ts-expect-error Parameter keys belong to the selected query.
    await context.query('products', { days: 7 });
    // @ts-expect-error Parameters are scalar values.
    await context.query('products', { limit: [] });
    // @ts-expect-error Registered operations expose only named execution.
    await context.lakehouse.queryAll('SELECT 1');
    return context.query('products', { limit: 5 }, { limit: 2 });
  },
});

// @ts-expect-error Evidence names are derived from the same exact registry keys.
compileOnly(operation.queryNames.inventedQuery);

const connection = connectionCheck({
  connection: {
    projections: { value: { type: 'number' } } as const,
    statement: 'SELECT 1',
    params: {},
  },
});
// @ts-expect-error Connectivity helpers preserve their query names too.
compileOnly(connection.queryNames.inventedQuery);

// @ts-expect-error Every app config declares its query registry, including static apps.
defineDataApp({
  title: 'Missing queries',
  description: 'An app without a declared query registry.',
  scope: { organization: 'demo', environment: 'test' },
  appearance: {},
});

defineOperation({
  queries: {},
  // @ts-expect-error Query names are derived; they cannot be declared separately.
  queryNames: { custom: 'custom' },
  policy: { maxQueryRows: 1, maxDurationMs: 1000 },
  async run() {
    return true;
  },
});

defineDataApp({
  title: 'Invalid config',
  description: 'Validate application configuration.',
  scope: { organization: 'demo', environment: 'test' },
  // @ts-expect-error Config helpers reject unsupported appearance settings.
  appearance: { theme: 'invented' },
  queries: {},
});

defineDataApp({
  title: 'Invalid config',
  description: 'Validate application configuration.',
  scope: { organization: 'demo', environment: 'test' },
  appearance: {},
  // @ts-expect-error Config helpers reject unknown config fields.
  invented: true,
  queries: {},
});

defineDataApp({
  title: 'Invalid declarations',
  description: 'Validate query parameter declarations.',
  scope: { organization: 'demo', environment: 'test' },
  appearance: {},
  queries: {
    ping: {
      projections: { value: { type: 'number' } } as const,
      statement: 'SELECT 1',
      // @ts-expect-error Parameters are a keyed map.
      params: [],
    },
    scalar: {
      projections: { value: { type: 'number' } } as const,
      statement: 'SELECT $value',
      // @ts-expect-error Defaults must match the authoring schema.
      params: { value: { type: 'number', defaultValue: [] } },
    },
  },
});

const typedOperation = dataApp.defineOperation({
  input: (value: unknown) => Number(value),
  checks: [2],
  policy: { maxQueryRows: 10, maxDurationMs: 1000 },
  async run({ query }, input) {
    await query('products', { limit: input });
    return String(input);
  },
});
const typedInput: number = typedOperation.input(2);
const typedOutput: OutputOf<typeof typedOperation> = 'two';
// @ts-expect-error Operation data is what run returns.
const untypedOutput: OutputOf<typeof typedOperation> = 2;
// @ts-expect-error Operations parse query rows once, in run; there is no output parser.
compileOnly(typedOperation.output);
compileOnly(typedInput);
compileOnly(typedOutput);
compileOnly(untypedOutput);

dataApp.defineOperation({
  // @ts-expect-error Bound operations cannot replace the app's query registry.
  queries: {},
  policy: { maxQueryRows: 10, maxDurationMs: 1000 },
  async run() {
    return true;
  },
});

defineDataApp({
  title: 'Minimal app',
  description: 'Explore the declared query results.',
  scope: { organization: 'demo', environment: 'test' },
  queries: {},
});

defineDataApp({
  title: 'Invalid subtitle',
  // @ts-expect-error A declared description is text, not executable composition.
  description: () => 'Dynamic subtitle',
  scope: { organization: 'demo', environment: 'test' },
  queries: {},
});

const mutableQueries = {
  products: {
    projections: { value: { type: 'number' } } as const,
    statement: 'SELECT $limit',
    params: { limit: { type: 'number', defaultValue: 1 } },
  },
} satisfies QueryDefinitions;
const immutableApp = defineDataApp({
  title: 'Owned queries',
  description: 'Inspect immutable query defaults.',
  scope: { organization: 'demo', environment: 'test' },
  queries: mutableQueries,
});
// @ts-expect-error App registry ownership cannot be replaced.
immutableApp.queries = mutableQueries;
// @ts-expect-error Registry statements remain immutable even for mutable inputs.
immutableApp.queries.products.statement = 'SELECT 2';
// @ts-expect-error Parameter defaults cannot diverge from the bound operation registry.
immutableApp.queries.products.params.limit.defaultValue = 7;

// @ts-expect-error Every app declares what it helps readers explore.
defineDataApp({
  title: 'Missing description',
  scope: { organization: 'demo', environment: 'test' },
  queries: {},
});

const missingParams = {
  statement: 'SELECT 1 AS value',
  projections: { value: { type: 'number' } },
} as const;
defineDataApp({
  title: 'Missing params',
  description: 'Report the query that omits params.',
  scope: { organization: 'demo', environment: 'test' },
  queries: {
    valid: { ...missingParams, params: {} },
    // @ts-expect-error Every query declares params, even when empty.
    invalid: missingParams,
  },
});
defineOperation({
  queries: {
    valid: { ...missingParams, params: {} },
    // @ts-expect-error Standalone operations also require params.
    invalid: missingParams,
  },
  policy: { maxQueryRows: 1 },
  async run() {
    return true;
  },
});
connectionCheck({
  // @ts-expect-error Connection queries also require params.
  connection: {
    statement: 'SELECT 1 AS value',
    projections: { value: { type: 'number' } },
  },
});

defineDataApp({
  title: 'Cached queries',
  description: 'Verify query maxAge declarations.',
  scope: { organization: 'demo', environment: 'test' },
  queries: {
    hourly: {
      projections: { value: { type: 'number' } },
      statement: 'SELECT 1 AS value',
      params: {},
      maxAge: '1h',
    },
    seconds: {
      projections: { value: { type: 'number' } },
      statement: 'SELECT 1 AS value',
      params: {},
      // @ts-expect-error maxAge uses minutes, hours, or days.
      maxAge: '30s',
    },
    zero: {
      projections: { value: { type: 'number' } },
      statement: 'SELECT 1 AS value',
      params: {},
      // @ts-expect-error maxAge starts at one minute.
      maxAge: '0m',
    },
    sixtyMinutes: {
      projections: { value: { type: 'number' } },
      statement: 'SELECT 1 AS value',
      params: {},
      // @ts-expect-error 60 minutes is '1h'.
      maxAge: '60m',
    },
    dayInHours: {
      projections: { value: { type: 'number' } },
      statement: 'SELECT 1 AS value',
      params: {},
      // @ts-expect-error 24 hours is '1d'.
      maxAge: '24h',
    },
    twoDays: {
      projections: { value: { type: 'number' } },
      statement: 'SELECT 1 AS value',
      params: {},
      // @ts-expect-error maxAge is at most one day.
      maxAge: '2d',
    },
  },
});
