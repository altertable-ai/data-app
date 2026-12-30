import { defineDataApp } from '@altertable/data-app';
import { appDiagnostics, createDataClient } from '@altertable/data-app/client';
import type { HostedLakehouse } from '@altertable/data-app/contract';
import { expect, test, vi } from 'vitest';

function sourceApp(mode: 'single' | 'multiple' = 'single') {
  const app = defineDataApp({
    title: 'Sales',
    description: 'Sales',
    scope: { organization: 'Example', environment: 'test' },
    queries: {
      regions: {
        statement:
          'SELECT region AS value, region AS label FROM regions WHERE ($member IS NULL OR region = $member)',
        params: { member: { type: 'string', nullable: true } },
        projections: { value: { type: 'string' }, label: { type: 'string' } },
      },
      customers: {
        statement:
          'SELECT id AS value, name AS label FROM customers WHERE tenant = $tenant AND ($member IS NULL OR id = $member)',
        params: {
          member: { type: 'number', nullable: true },
          tenant: { type: 'string', defaultValue: 'public' },
        },
        projections: {
          value: { type: 'number' },
          label: { type: 'string' },
          count: { type: 'number' },
        },
      },
      business: {
        statement: 'SELECT sales FROM sales',
        params: {},
        projections: { sales: { type: 'number' } },
      },
    },
  });
  const region = app.defineDimension({
    key: 'region',
    label: 'Region',
    selectionMode: 'single',
    valueType: 'string',
    source: { query: 'regions' },
  });
  const customer = app.defineDimension({
    key: 'customer',
    label: 'Customer',
    selectionMode: mode,
    allowExclusion: true,
    valueType: 'number',
    source: { query: 'customers' },
  });
  const input = {
    region: { kind: 'all' } as const,
    customer: {
      kind: 'include' as const,
      members: [{ kind: 'value' as const, value: 999 }],
    },
  };
  const operations = {
    sales: app.defineOperation({
      filters: { region, customer },
      policy: { maxDurationMs: 1000, maxQueryRows: 200 },
      async run({ query }) {
        return (await query('business')).rows;
      },
    }),
  };
  return { app, region, customer, input, operations };
}

test('invalid memberships and failed lookups prevent business execution', async () => {
  const { operations, input } = sourceApp();
  for (const fail of [false, true]) {
    let business = false;
    const client = createDataClient({
      operations,
      lakehouse: {
        async queryAllById(queryId) {
          if (queryId === 'customers') {
            if (fail) throw new Error('Lookup failed');
            return {
              columns: [{ name: 'value' }, { name: 'label' }],
              rows: [],
            };
          }
          business = true;
          throw new Error('Must not run');
        },
      },
    });
    await expect(client.query('sales', input)).rejects.toMatchObject({
      code: fail ? 'query_failed' : 'invalid_input',
    });
    expect(business).toBe(false);
  }
});

test('a copied source dimension still validates its members', async () => {
  const { app, customer, input } = sourceApp();
  const ran: string[] = [];
  const client = createDataClient({
    operations: {
      sales: app.defineOperation({
        filters: { customer: { ...customer } },
        policy: { maxDurationMs: 1000, maxQueryRows: 200 },
        async run({ query }) {
          return (await query('business')).rows;
        },
      }),
    },
    lakehouse: {
      async queryAllById(queryId) {
        ran.push(queryId);
        return { columns: [{ name: 'value' }, { name: 'label' }], rows: [] };
      },
    },
  });
  await expect(
    client.query('sales', { customer: input.customer })
  ).rejects.toMatchObject({ code: 'invalid_input' });
  expect(ran).toEqual(['customers']);
});

test('source declarations require an exact lookup parameter', () => {
  const { app } = sourceApp();
  expect(() =>
    app.defineDimension({
      key: 'bad',
      label: 'Bad',
      valueType: 'string',
      selectionMode: 'single',
      // @ts-expect-error Exercise invalid JavaScript source declarations.
      source: { query: 'business' },
    })
  ).toThrow('declare member');
});

test('source declarations reject a query with the wrong member and option type', () => {
  const { app } = sourceApp();
  expect(() =>
    app.defineDimension({
      key: 'bad',
      label: 'Bad',
      valueType: 'string',
      selectionMode: 'single',
      // @ts-expect-error JavaScript consumers must receive the same contract validation.
      source: { query: 'customers' },
    })
  ).toThrow('matching nullable member');
});

test('cancellation during a membership lookup prevents late business execution', async () => {
  const { operations, input } = sourceApp();
  let completeLookup: (() => void) | undefined;
  let startLookup: (() => void) | undefined;
  const started = new Promise<void>(resolve => {
    startLookup = resolve;
  });
  let business = false;
  const client = createDataClient({
    operations,
    lakehouse: {
      async queryAllById(queryId) {
        if (queryId === 'customers') {
          startLookup!();
          await new Promise<void>(resolve => {
            completeLookup = resolve;
          });
          return {
            columns: [{ name: 'value' }, { name: 'label' }],
            rows: [[999, 'Beyond first page']],
          };
        }
        business = true;
        return { columns: [], rows: [] };
      },
    },
  });
  const controller = new AbortController();
  const request = client.query('sales', input, { signal: controller.signal });
  const rejected = expect(request).rejects.toBeDefined();
  await started;
  controller.abort();
  await rejected;
  completeLookup!();
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(business).toBe(false);
});

for (const kind of ['include', 'exclude'] as const) {
  test(`every ${kind} member validates independently before business execution`, async () => {
    const { operations, input } = sourceApp('multiple');
    const calls: (number | string)[] = [];
    const client = createDataClient({
      operations,
      lakehouse: {
        async queryAllById(queryId, { params }) {
          if (queryId === 'customers') {
            calls.push(params!.member as number);
            return {
              columns: [{ name: 'value' }, { name: 'label' }],
              rows: [[params!.member, `Customer ${params!.member}`]],
            };
          }
          calls.push('business');
          return { columns: [], rows: [] };
        },
      },
    });
    await client.query('sales', {
      ...input,
      customer: {
        kind,
        members: [
          { kind: 'value', value: 999 },
          { kind: 'value', value: 1000 },
        ],
      },
    });
    expect(calls).toEqual([999, 1000, 'business']);
  });
}

test('selected members are checked together, a few at a time, until one fails', async () => {
  const { operations, input } = sourceApp('multiple');
  const members = Array.from({ length: 20 }, (_, index) => ({
    kind: 'value' as const,
    value: index,
  }));
  async function load(rejected?: number) {
    let running = 0;
    let peak = 0;
    const checked: number[] = [];
    const client = createDataClient({
      operations,
      lakehouse: {
        async queryAllById(queryId, { params }) {
          if (queryId !== 'customers') return { columns: [], rows: [] };
          const member = params!.member as number;
          checked.push(member);
          peak = Math.max(peak, ++running);
          await new Promise(resolve => setTimeout(resolve, 5));
          running--;
          return {
            columns: [{ name: 'value' }, { name: 'label' }],
            rows: member === rejected ? [] : [[member, `Customer ${member}`]],
          };
        },
      },
    });
    const result = await client
      .query('sales', { ...input, customer: { kind: 'include', members } })
      .then(
        () => 'loaded',
        (error: { code: string }) => error.code
      );
    await new Promise(resolve => setTimeout(resolve, 20));
    return { result, peak, checked };
  }
  const loaded = await load();
  expect(loaded.result).toBe('loaded');
  expect(loaded.checked).toEqual(members.map(({ value }) => value));
  expect(loaded.peak).toBeGreaterThan(1);
  expect(loaded.peak).toBeLessThanOrEqual(6);
  const failed = await load(0);
  expect(failed.result).toBe('invalid_input');
  expect(failed.checked.length).toBeLessThan(members.length);
});

test('malformed selections fail at the parser boundary', () => {
  const { operations, input } = sourceApp();
  for (const members of [
    [null],
    [{ kind: 'value', value: 'wrong type' }],
    [{ kind: 'missing' }],
  ])
    expect(() =>
      operations.sales.input({
        ...input,
        customer: { kind: 'include', members },
      })
    ).toThrow('Invalid Customer');
});

test('operations sharing a client share one source dimension declaration', () => {
  const { app, operations, customer } = sourceApp();
  const other = sourceApp().customer;
  const policy = { maxDurationMs: 1000, maxQueryRows: 200 };
  const lakehouse: HostedLakehouse = {
    async queryAllById() {
      return { columns: [], rows: [] };
    },
  };
  const customers = app.defineOperation({
    filters: { customer },
    policy,
    async run() {
      return 0;
    },
  });
  expect(
    createDataClient({ operations: { ...operations, customers }, lakehouse })
      .filters
  ).toEqual({ sales: operations.sales.filters, customers: { customer } });
  const replaced = app.defineOperation({
    filters: { customer: other },
    policy,
    async run() {
      return 0;
    },
  });
  expect(() =>
    createDataClient({ operations: { ...operations, replaced }, lakehouse })
  ).toThrow('Dimension source keys must be unique across the app.');
  const renamed = app.defineOperation({
    filters: { buyer: other },
    policy,
    async run() {
      return 0;
    },
  });
  expect(() =>
    createDataClient({ operations: { ...operations, renamed }, lakehouse })
  ).toThrow('Dimension source keys must be unique across the app.');
});

test('a cached membership lookup does not date the shown data', async () => {
  const { operations, input } = sourceApp();
  const client = createDataClient({
    operations,
    lakehouse: {
      async queryAllById(queryId, { params }) {
        if (queryId === 'customers')
          return {
            columns: [{ name: 'value' }, { name: 'label' }],
            rows: [[params!.member, 'Customer']],
            cachedAt: '2026-12-01T12:00:00.000Z',
          };
        return {
          columns: [{ name: 'sales' }],
          rows: [[10]],
          cachedAt: '2026-12-02T10:30:00.000Z',
        };
      },
    },
  });
  const response = await client.query('sales', input);
  expect(response.queriedAt).toBe('2026-12-02T10:30:00.000Z');
});

test.each([
  { source: { query: 'regions' }, limit: 60_000 },
  { source: { query: 'regions', maxDurationMs: 20 }, limit: 20 },
] as const)(
  'source options stop loading after $limit ms',
  async ({ source, limit }) => {
    const { app } = sourceApp();
    const region = app.defineDimension({
      key: 'slow-region',
      label: 'Region',
      selectionMode: 'single',
      valueType: 'string',
      source,
    });
    const sales = app.defineOperation({
      filters: { region },
      policy: { maxDurationMs: 1000, maxQueryRows: 200 },
      async run() {
        return 0;
      },
    });
    const client = createDataClient({
      operations: { sales },
      lakehouse: { queryAllById: () => new Promise(() => {}) },
    });
    // Reach the limit without waiting for it.
    const timer = vi
      .spyOn(AbortSignal, 'timeout')
      .mockImplementation(() =>
        AbortSignal.abort(new DOMException('Timed out', 'TimeoutError'))
      );
    const options = '__dimension:slow-region';
    try {
      await expect(
        client.query(options as 'sales', { member: null } as never)
      ).rejects.toMatchObject({ code: 'timeout' });
      expect(
        appDiagnostics.snapshot().failures.find(({ name }) => name === options)
      ).toMatchObject({
        message: `The operation exceeded its ${limit} ms time limit.`,
      });
    } finally {
      timer.mockRestore();
      appDiagnostics.clear('operation', options);
    }
  }
);

test('source declarations reject a time limit that is not positive', () => {
  const { app } = sourceApp();
  expect(() =>
    app.defineDimension({
      key: 'bad',
      label: 'Bad',
      valueType: 'string',
      selectionMode: 'single',
      source: { query: 'regions', maxDurationMs: 0 },
    })
  ).toThrow('positive duration limit');
});
