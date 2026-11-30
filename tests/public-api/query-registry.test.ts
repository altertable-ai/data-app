import { defineDataApp, type DataAppConfig } from '@altertable/data-app';
import {
  createDataClient,
  createLocalQueryLakehouse,
  installLocalQueryLakehouse,
} from '@altertable/data-app/client';
import {
  defineOperation,
  type HostedLakehouse,
  type QueryDefinitions,
  type QueryParameters,
} from '@altertable/data-app/contract';
import { expect, test, vi } from 'vitest';

const dataApp = defineDataApp({
  title: 'Products',
  description: 'Explore products for the selected organization.',
  scope: { organization: 'demo', environment: 'test' },
  appearance: { theme: 'system' },
  queries: {
    products: {
      projections: { org_id: { type: 'string' } } as const,
      statement:
        'SELECT org_id FROM products WHERE org_id = $orgId LIMIT $limit',
      params: {
        orgId: { type: 'string' },
        limit: { type: 'number', defaultValue: 10 },
      },
    },
  },
});

function products(values: Record<string, unknown> = {}) {
  const definition: QueryDefinitions[string] = dataApp.queries.products;
  return defineOperation({
    // @ts-expect-error Exercise an intentionally erased runtime registry.
    queries: { products: definition },
    policy: { maxQueryRows: 20, maxDurationMs: 1000 },
    async run({ query }) {
      // @ts-expect-error Exercise runtime validation of an untyped parameter bag.
      return query('products', values);
    },
  });
}

type DeliveredQuery = {
  queryId: string;
  params?: QueryParameters;
};

function source(delivered: DeliveredQuery[] = []): HostedLakehouse {
  return {
    async queryAllById(queryId, { limit, params }) {
      delivered.push({
        queryId,
        ...(params === undefined ? {} : { params }),
      });
      expect(limit).toBe(20);
      return {
        columns: [{ name: 'org_id' }],
        rows: [['org-1']],
        queryId: 'q1',
      };
    },
  };
}

test('config queries execute defaults and overrides with browser query evidence', async () => {
  const delivered: DeliveredQuery[] = [];
  const operations = { products: products({ orgId: 'org-1' }) };
  expect(operations.products.queryNames).toEqual({ products: 'products' });
  const browser = createDataClient({
    operations,
    lakehouse: source(delivered),
  });
  const result = await browser.query('products', {});
  expect(result.queries).toEqual([
    {
      name: 'products',
      statement: dataApp.queries.products.statement,
      params: { orgId: 'org-1', limit: 10 },
      queryId: 'q1',
    },
  ]);
  const overridden = createDataClient({
    operations: { products: products({ orgId: 'org-1', limit: 5 }) },
    lakehouse: source(delivered),
  });
  await overridden.query('products', {});
  expect(delivered).toEqual([
    { queryId: 'products', params: { orgId: 'org-1', limit: 10 } },
    { queryId: 'products', params: { orgId: 'org-1', limit: 5 } },
  ]);
});

test('hosted execution sends the registered query ID without a SQL statement', async () => {
  const calls: { queryId: string; params?: QueryParameters }[] = [];
  const hosted: HostedLakehouse = {
    async queryAllById(queryId, { limit, params }) {
      expect(limit).toBe(20);
      calls.push({ queryId, params });
      return { columns: [{ name: 'org_id' }], rows: [['org-1']] };
    },
  };
  const client = createDataClient({
    operations: { products: products({ orgId: 'org-1' }) },
    lakehouse: hosted,
  });
  await expect(client.query('products', {})).resolves.toMatchObject({
    data: { rows: [{ org_id: 'org-1' }] },
  });
  expect(calls).toEqual([
    { queryId: 'products', params: { orgId: 'org-1', limit: 10 } },
  ]);
});

test('a forced request forces its hosted queries, and other requests send no flag', async () => {
  const calls: (boolean | undefined)[] = [];
  const client = createDataClient({
    operations: { products: products({ orgId: 'org-1' }) },
    lakehouse: {
      async queryAllById(_queryId, { forceRefresh }) {
        calls.push(forceRefresh);
        return { columns: [{ name: 'org_id' }], rows: [['org-1']] };
      },
    },
  });
  await client.query('products', {}, { forceRefresh: true });
  await client.query('products', {});
  expect(calls).toEqual([true, undefined]);
});

test('local query adapter posts the ID and parameters to the Bun route', async () => {
  const requests: { url: string; body: unknown }[] = [];
  const lakehouse = createLocalQueryLakehouse('/api/query', (async (
    url: RequestInfo | URL,
    options?: RequestInit
  ) => {
    requests.push({
      url: url instanceof Request ? url.url : url.toString(),
      body: JSON.parse(options?.body as string),
    });
    return Response.json({
      columns: [{ name: 'org_id' }],
      rows: [['org-1']],
    });
  }) as typeof fetch);
  const client = createDataClient({
    operations: { products: products({ orgId: 'org-1' }) },
    lakehouse,
  });
  // The local server has no cache and rejects other fields.
  await client.query('products', {}, { forceRefresh: true });
  expect(requests).toEqual([
    {
      url: '/api/query/products',
      body: { limit: 20, params: { orgId: 'org-1', limit: 10 } },
    },
  ]);
});

test('local installation lets the same operation client run in the browser', async () => {
  const frame = {} as Window;
  vi.stubGlobal('window', frame);
  const calls: string[] = [];
  const uninstall = installLocalQueryLakehouse(frame, {
    async queryAllById(queryId) {
      calls.push(queryId);
      return { columns: [{ name: 'org_id' }], rows: [['org-1']] };
    },
  });
  try {
    const operations = dataApp.defineOperations({
      products: products({ orgId: 'org-1' }),
    });
    const client = operations.createDataClient();
    await expect(client.query('products', {})).resolves.toMatchObject({
      data: { rows: [{ org_id: 'org-1' }] },
    });
    expect(calls).toEqual(['products']);
  } finally {
    uninstall();
    vi.unstubAllGlobals();
  }
});

test('query failures reject missing, extra, invalid, and inherited parameters before source execution', async () => {
  const delivered: DeliveredQuery[] = [];
  for (const values of [
    {},
    { orgId: 'org-1', days: 7 },
    { orgId: undefined },
    { orgId: [] },
    { orgId: 'org-1', limit: NaN },
    Object.create({ orgId: 'org-1' }) as Record<string, unknown>,
  ]) {
    const client = createDataClient({
      operations: { products: products(values) },
      lakehouse: source(delivered),
    });
    await expect(client.query('products', {})).rejects.toMatchObject({
      code: 'query_failed',
    });
  }
  expect(delivered).toEqual([]);
});

test('registry validation checks declarations and defaults without interpreting SQL', () => {
  const malformed: QueryDefinitions[string][] = [
    { statement: '', params: {}, projections: { value: { type: 'number' } } },
    {
      statement: 'SELECT $value',
      params: {
        value: { type: 'number', defaultValue: Infinity },
      },
      projections: { value: { type: 'number' } },
    },
  ];
  for (const query of malformed) {
    expect(() =>
      defineOperation({
        // @ts-expect-error Exercise malformed runtime declarations.
        queries: { query },
        policy: { maxQueryRows: 20, maxDurationMs: 1000 },
        async run() {
          return true;
        },
      })
    ).toThrow();
  }
});

test('query delivery preserves SQL and parameter values for backend interpretation', async () => {
  const statement = `SELECT $text, $number, $boolean, $nullable, $text,
'$ignored', "column$ignored", $$ $ignored $$, $tag$ $ignored $tag$, E'escaped\\' $ignored'
-- $ignored
/* $ignored /* $ignored */ $ignored */`;
  const operation = defineOperation({
    queries: {
      scalars: {
        projections: { org_id: { type: 'string' } } as const,
        statement,
        params: {
          text: { type: 'string' },
          number: { type: 'number', defaultValue: 0 },
          boolean: { type: 'boolean', defaultValue: false },
          nullable: { type: 'null', defaultValue: null },
        },
      },
    },
    policy: { maxQueryRows: 20, maxDurationMs: 1000 },
    async run({ query }) {
      return query('scalars', {
        text: "a'; DROP TABLE products; -- \\ $number",
      });
    },
  });
  const { queries } = await createDataClient({
    operations: { scalars: operation },
    lakehouse: source(),
  }).query('scalars', {});
  expect(queries).toMatchObject([
    {
      statement,
      params: {
        text: "a'; DROP TABLE products; -- \\ $number",
        number: 0,
        boolean: false,
        nullable: null,
      },
    },
  ]);
});

test('registered operation context exposes only named execution and rejects raw SQL and unknown names', async () => {
  const delivered: DeliveredQuery[] = [];
  for (const raw of [true, false]) {
    const operation = dataApp.defineOperation({
      policy: { maxQueryRows: 20, maxDurationMs: 1000 },
      async run(context) {
        expect(context).not.toHaveProperty('lakehouse');

        if (raw) {
          // @ts-expect-error Registered queries do not accept SQL.
          return context.query('products', 'SELECT 1');
        }
        // @ts-expect-error Only declared names are accepted.
        return context.query('__proto__');
      },
    });
    await expect(
      createDataClient({
        operations: { products: operation },
        lakehouse: source(delivered),
      }).query('products', {})
    ).rejects.toMatchObject({ code: 'query_failed' });
  }
  expect(delivered).toEqual([]);
});

test('SQL placeholders and syntax are passed to the backend without inspection', async () => {
  const definitions = {
    backendSyntax: {
      projections: { org_id: { type: 'string' } } as const,
      statement: "SELECT $backendOnly, $1, 'unterminated /* $value",
      params: {
        value: {
          type: 'string',

          defaultValue: 'raw\nvalue\0',
        },
      },
    },
  } satisfies QueryDefinitions;
  const operation = defineOperation({
    queries: definitions,
    policy: { maxQueryRows: 20, maxDurationMs: 1000 },
    async run({ query }) {
      return query('backendSyntax');
    },
  });
  const { queries } = await createDataClient({
    operations: { query: operation },
    lakehouse: source(),
  }).query('query', {});
  expect(queries).toMatchObject([
    {
      statement: definitions.backendSyntax.statement,
      params: { value: 'raw\nvalue\0' },
    },
  ]);
});

test('app definitions keep their query registries independent', async () => {
  const firstApp = defineDataApp({
    title: 'First',
    description: 'Verify the first independent query registry.',
    scope: { organization: 'demo', environment: 'test' },
    appearance: {},
    queries: {
      count: {
        projections: { org_id: { type: 'string' } } as const,
        statement: 'SELECT $limit',
        params: { limit: { type: 'number', defaultValue: 3 } },
      },
    },
  });
  const secondApp = defineDataApp({
    title: 'Second',
    description: 'Verify the second independent query registry.',
    scope: { organization: 'demo', environment: 'test' },
    appearance: {},
    queries: {
      count: {
        projections: { org_id: { type: 'string' } } as const,
        statement: 'SELECT $limit + 1',
        params: { limit: { type: 'number', defaultValue: 7 } },
      },
    },
  });
  const disclosed: unknown[] = [];
  const policy = { maxQueryRows: 20, maxDurationMs: 1000 };
  for (const count of [
    firstApp.defineOperation({
      policy,
      async run({ query }) {
        return query('count');
      },
    }),
    secondApp.defineOperation({
      policy,
      async run({ query }) {
        return query('count');
      },
    }),
  ]) {
    const { queries } = await createDataClient({
      operations: { count },
      lakehouse: source(),
    }).query('count', {});
    disclosed.push(...queries!);
  }
  expect(disclosed).toMatchObject([
    { statement: 'SELECT $limit', params: { limit: 3 } },
    { statement: 'SELECT $limit + 1', params: { limit: 7 } },
  ]);
  expect(firstApp.title).toBe('First');
  expect(secondApp.title).toBe('Second');
});

test('the app owns one immutable registry independent of later caller mutations', async () => {
  const input = {
    title: 'Owned registry',
    description: 'Verify registry ownership and parameter defaults.',
    scope: { organization: 'demo', environment: 'test' },
    queries: {
      selected: {
        projections: { org_id: { type: 'string' } } as const,
        statement: 'SELECT $value',
        params: { value: { type: 'number', defaultValue: 3 } },
      },
    },
  } satisfies DataAppConfig;
  const originalQueries = input.queries;
  const app = defineDataApp(input);
  input.queries = {
    selected: {
      projections: { org_id: { type: 'string' } } as const,
      statement: 'SELECT $value + 1',
      params: { value: { type: 'number', defaultValue: 7 } },
    },
  };
  originalQueries.selected.statement = 'SELECT 99';
  originalQueries.selected.params.value.defaultValue = 99;
  expect(Reflect.set(app, 'queries', input.queries)).toBe(false);
  expect(Reflect.set(app.queries, 'selected', input.queries.selected)).toBe(
    false
  );
  expect(Reflect.set(app.queries.selected, 'statement', 'SELECT 99')).toBe(
    false
  );
  expect(
    Reflect.set(app.queries.selected.params, 'value', { defaultValue: 99 })
  ).toBe(false);
  expect(
    Reflect.set(app.queries.selected.params.value, 'defaultValue', 99)
  ).toBe(false);
  const operation = app.defineOperation({
    policy: { maxQueryRows: 20, maxDurationMs: 1000 },
    async run({ query }) {
      return query('selected');
    },
  });
  const { queries } = await createDataClient({
    operations: { selected: operation },
    lakehouse: source(),
  }).query('selected', {});
  expect(app.queries.selected).toEqual({
    statement: 'SELECT $value',
    params: { value: { type: 'number', defaultValue: 3 } },
    projections: { org_id: { type: 'string' } },
  });
  expect(queries).toMatchObject([
    {
      statement: app.queries.selected.statement,
      params: { value: app.queries.selected.params.value.defaultValue },
    },
  ]);
});
