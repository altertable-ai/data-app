import { createDataAppRepairSession } from '@altertable/data-app-embed';
import { appDiagnostics, createDataClient } from '@altertable/data-app/client';
import {
  DataSourceError,
  type DataOperations,
} from '@altertable/data-app/contract';
import { describe, expect, test } from 'vitest';

function report(name = 'broken') {
  return {
    failures: [{ kind: 'render' as const, name, message: 'Invalid series' }],
    pending: 0,
    truncated: 0,
  };
}
function tick() {
  return new Promise(resolve => setTimeout(resolve, 0));
}
describe('shared repair sessions', () => {
  test('three automatic requests across revisions, healthy reports, reloads and restored viewers', async () => {
    const state = { automaticRequests: 0, attemptedRevisions: [] as string[] };
    const delivered: string[] = [];
    const options = {
      state,
      onStateChange: () => {},
      onRepairRequest: async (_: unknown, context: { revision: string }) => {
        delivered.push(context.revision);
      },
    };
    let session = createDataAppRepairSession(options);
    for (let i = 1; i <= 4; i++) {
      const lease = session.connect(`rev-${i}`);
      lease.report(report());
      await tick();
      lease.report({ ...report(), failures: [] });
      lease.dispose();
      session = createDataAppRepairSession(options);
      session.connect(`rev-${i}`).report(report());
      await tick();
    }
    expect(delivered).toEqual(['rev-1', 'rev-2', 'rev-3']);
    expect(state.automaticRequests).toBe(3);
    await session.requestRepair();
    await session.requestRepair();
    expect(delivered).toEqual(['rev-1', 'rev-2', 'rev-3', 'rev-4', 'rev-4']);
    expect(state.automaticRequests).toBe(3);
  });
  test('serializes repair requests and waits for the latest settled report', async () => {
    let release!: () => void;
    const state = { automaticRequests: 0, attemptedRevisions: [] as string[] };
    const sent: string[] = [];
    const session = createDataAppRepairSession({
      state,
      onStateChange: () =>
        new Promise<void>(resolve => {
          release = resolve;
        }),
      onRepairRequest: async report => {
        sent.push(report.failures.map(failure => failure.name).join(','));
      },
    });
    const stale = session.connect('old');
    const lease = session.connect('new');
    stale.report(report('stale'));
    expect(session.snapshot().report).toBeUndefined();
    lease.report({ ...report(), pending: 1 });
    expect(sent).toEqual([]);
    lease.report(report('first'));
    lease.report({ ...report('still running'), pending: 1 });
    await Promise.all([
      session.requestRepair(),
      lease.requestRepair(),
      session.requestRepair(),
    ]);
    release();
    await tick();
    expect(sent).toEqual([]);
    expect(state.automaticRequests).toBe(1);
    lease.report(report('latest'));
    await tick();
    expect(sent).toEqual(['latest']);
    expect(state.automaticRequests).toBe(1);
    expect(session.snapshot().status).toBe('accepted');
  });
  test.each(['save', 'delivery'])('failed %s cannot loop', async failure => {
    const state = { automaticRequests: 0, attemptedRevisions: [] as string[] };
    let attempts = 0;
    const session = createDataAppRepairSession({
      state,
      onStateChange: () => {
        if (failure === 'save') throw new Error();
      },
      onRepairRequest: async () => {
        attempts++;
        throw new Error();
      },
    });
    const lease = session.connect('one');
    lease.report(report());
    await tick();
    for (let i = 0; i < 5; i++) lease.report(report());
    await tick();
    expect(attempts).toBe(failure === 'save' ? 0 : 1);
    expect(session.snapshot().status).toBe('failed');
    expect(state.automaticRequests).toBe(1);
    await session.requestRepair();
    expect(attempts).toBe(failure === 'save' ? 1 : 2);
    expect(state.automaticRequests).toBe(1);
  });
  test.each(['saving', 'settling'])(
    'superseded session cannot deliver while %s',
    async phase => {
      let release!: () => void;
      let saves = 0;
      const delivered: string[] = [];
      const session = createDataAppRepairSession({
        state: { automaticRequests: 0, attemptedRevisions: [] },
        onStateChange: () => {
          if (++saves > 1) return;
          return new Promise<void>(resolve => {
            release = resolve;
          });
        },
        onRepairRequest: async (_, context) => {
          delivered.push(context.revision);
        },
      });
      const old = session.connect('old');
      old.report(report());
      if (phase === 'settling') {
        old.report({ ...report(), pending: 1 });
        release();
        await tick();
      }
      session.connect('replacement').report(report());
      if (phase === 'saving') release();
      old.report(report('stale'));
      await tick();
      expect(delivered).toEqual(['replacement']);
    }
  );
});

test('repair reports redact credentials and sanitize source locations', () => {
  const session = createDataAppRepairSession({
    state: { automaticRequests: 0, attemptedRevisions: [] },
    onStateChange() {},
  });
  const headers = [
    'Authorization: Bearer synthetic-credential',
    'Authorization: Basic synthetic-credential==',
    'Authorization=Bearer synthetic-credential',
    'Proxy-Authorization: Bearer "synthetic-credential"',
    'Authorization: "Bearer synthetic-credential"',
    'X-Api-Key: synthetic-credential',
    'Api-Key=synthetic-credential',
    'Cookie: session=synthetic-credential; csrf=synthetic-credential',
    'Set-Cookie: session=synthetic-credential; Path=/',
  ];
  session.connect('one').report({
    ...report(),
    failures: headers.map((message, index) => ({
      kind: 'query',
      name: `query-${index}`,
      message,
      source: {
        file: '/Users/example/private/app.tsx?token=synthetic-credential',
        line: 42,
        column: 7,
      },
    })),
  });
  const sanitized = session.snapshot().report!;
  expect(sanitized.failures).toHaveLength(headers.length);
  expect(JSON.stringify(sanitized)).not.toContain('synthetic-credential');
  expect(JSON.stringify(sanitized)).not.toContain('/Users/example');
  expect(sanitized.failures[0]!.source).toEqual({
    file: 'app.tsx',
    line: 42,
    column: 7,
  });
});

test('caller cancellation leaves no query diagnostics or automatic repair request', async () => {
  let started!: () => void;
  const ready = new Promise<void>(resolve => {
    started = resolve;
  });
  const controller = new AbortController();
  const sent: unknown[] = [];
  const session = createDataAppRepairSession({
    state: { automaticRequests: 0, attemptedRevisions: [] },
    onStateChange() {},
    onRepairRequest: async report => {
      sent.push(report);
    },
  });
  const lease = session.connect('cancelled');
  const unsubscribe = appDiagnostics.subscribe(() =>
    lease.report(appDiagnostics.snapshot())
  );
  try {
    const operations = {
      cancelled: {
        input: () => ({}),
        checks: [{}] as const,
        queries: { cancelled: { statement: 'SELECT 1' } },
        policy: { maxQueryRows: 10, maxDurationMs: 1000 },
        run: ({ lakehouse, signal }) =>
          lakehouse.queryAllById('cancelled', {
            limit: 1,
            signal,
          }),
      },
    } satisfies DataOperations;
    const client = createDataClient({
      operations,
      lakehouse: {
        queryAllById: (_queryId, { signal }) =>
          new Promise<never>((_resolve, reject) => {
            started();
            signal.addEventListener('abort', () => reject(signal.reason), {
              once: true,
            });
          }),
      },
    });
    const request = client.query(
      'cancelled',
      {},
      { signal: controller.signal }
    );
    await ready;
    controller.abort(new DOMException('User cancelled', 'AbortError'));
    await expect(request).rejects.toThrow('User cancelled');
    await tick();
    expect(appDiagnostics.snapshot().failures).toEqual([]);
    expect(appDiagnostics.snapshot().pending).toBe(0);
    expect(sent).toEqual([]);
  } finally {
    unsubscribe();
    lease.dispose();
  }
});

test('manual report submission does not consume an automatic reservation', async () => {
  const state = { automaticRequests: 0, attemptedRevisions: [] as string[] };
  const sent: boolean[] = [];
  const session = createDataAppRepairSession({
    state,
    onStateChange() {},
    onRepairRequest: async (_, context) => {
      sent.push(context.automatic);
    },
  });
  const lease = session.connect('one');
  lease.report(report(), false);
  await lease.requestRepair();
  expect(sent).toEqual([false]);
  expect(state.automaticRequests).toBe(0);
});

test('same-label failure identities stay distinct and can be cleared independently', () => {
  appDiagnostics.record(
    'render',
    'Revenue',
    new Error('Bad series'),
    'widget-one'
  );
  appDiagnostics.record(
    'render',
    'Revenue',
    new Error('Bad axis'),
    'widget-two'
  );
  expect(
    appDiagnostics
      .snapshot()
      .failures.filter(failure => failure.name === 'Revenue')
  ).toHaveLength(2);
  appDiagnostics.clear('render', 'Revenue', 'widget-one');
  expect(
    appDiagnostics
      .snapshot()
      .failures.filter(failure => failure.name === 'Revenue')
  ).toHaveLength(1);
  appDiagnostics.clear('render', 'Revenue', 'widget-two');
});

test('live diagnostics tolerate large malformed stacks and retain normal frame locations', () => {
  const malformed = new Error('Broken chart');
  malformed.stack = `Error: Broken chart\n    at ${'!'.repeat(100_000)}`;
  const located = new Error('Broken chart');
  located.stack =
    'Error: Broken chart\n    at render (https://example.test/private/chart.js?v=1:42:7)';
  try {
    appDiagnostics.record('render', 'Malformed stack', malformed);
    appDiagnostics.record('render', 'Located stack', located);
    const failures = appDiagnostics.snapshot().failures;
    expect(
      failures.find(failure => failure.name === 'Malformed stack')
    ).toMatchObject({
      message: 'Broken chart',
    });
    expect(
      failures.find(failure => failure.name === 'Malformed stack')!.source
    ).toBeUndefined();
    expect(
      failures.find(failure => failure.name === 'Located stack')!.source
    ).toEqual({
      file: 'chart.js',
      line: 42,
      column: 7,
    });
  } finally {
    appDiagnostics.clear('render', 'Malformed stack');
    appDiagnostics.clear('render', 'Located stack');
  }
});

test('operation timeouts report their code and time limit', async () => {
  const operations = {
    slow: {
      input: () => ({}),
      checks: [{}] as const,
      queries: { slow: { statement: 'SELECT 1' } },
      policy: { maxQueryRows: 10, maxDurationMs: 20 },
      run: ({ lakehouse, signal }) =>
        lakehouse.queryAllById('slow', { limit: 1, signal }),
    },
  } satisfies DataOperations;
  const client = createDataClient({
    operations,
    lakehouse: {
      queryAllById: (_queryId, { signal }) =>
        new Promise<never>((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason), {
            once: true,
          });
        }),
    },
  });
  try {
    await expect(client.query('slow', {})).rejects.toMatchObject({
      code: 'timeout',
    });
    expect(
      appDiagnostics.snapshot().failures.find(({ name }) => name === 'slow')
    ).toMatchObject({
      kind: 'operation',
      code: 'timeout',
      message: 'The operation exceeded its 20 ms time limit.',
    });
  } finally {
    appDiagnostics.clear('operation', 'slow');
  }
});

test('a rejected input reports why to diagnostics and only that it failed to readers', async () => {
  const operations = {
    totals: {
      input(): object {
        throw new Error('Choose at most 31 days.');
      },
      checks: [{}] as const,
      queries: { totals: { statement: 'SELECT 1' } },
      policy: { maxQueryRows: 10, maxDurationMs: 1000 },
      run: async () => ({}),
    },
  } satisfies DataOperations;
  const client = createDataClient({
    operations,
    lakehouse: { queryAllById: async () => ({ columns: [], rows: [] }) },
  });
  try {
    await expect(client.query('totals', {})).rejects.toMatchObject({
      code: 'invalid_input',
      message: "Check this operation's inputs.",
    });
    expect(
      appDiagnostics.snapshot().failures.find(({ name }) => name === 'totals')
    ).toMatchObject({
      code: 'invalid_input',
      message: 'Choose at most 31 days.',
    });
  } finally {
    appDiagnostics.clear('operation', 'totals');
  }
});

test('repair reports keep failure codes', () => {
  const session = createDataAppRepairSession({
    state: { automaticRequests: 0, attemptedRevisions: [] },
    onStateChange() {},
  });
  session.connect('one').report({
    ...report(),
    failures: [
      { kind: 'operation', name: 'slow', code: 'timeout', message: 'Slow' },
    ],
  });
  expect(session.snapshot().report!.failures[0]).toMatchObject({
    code: 'timeout',
  });
});

test.each([
  ['retry', 'timeout', 'The operation exceeded its 30000 ms time limit.'],
  ['the app owner', 'source_forbidden', 'Data access denied.'],
])(
  'failures that %s settles wait for a manual repair request',
  async (_, code, message) => {
    const state = { automaticRequests: 0, attemptedRevisions: [] as string[] };
    const sent: boolean[] = [];
    const session = createDataAppRepairSession({
      state,
      onStateChange() {},
      onRepairRequest: async (_, context) => {
        sent.push(context.automatic);
      },
    });
    const lease = session.connect('one');
    const failure = { kind: 'operation' as const, name: 'slow', code, message };
    lease.report({ ...report(), failures: [failure] });
    await tick();
    expect(sent).toEqual([]);
    expect(state.automaticRequests).toBe(0);
    await lease.requestRepair();
    expect(sent).toEqual([false]);
    lease.report({ ...report(), failures: [failure, ...report().failures] });
    await tick();
    expect(sent).toEqual([false, true]);
  }
);

test('a busy lakehouse reports transient query and operation failures', async () => {
  const operations = {
    busy: {
      input: () => ({}),
      checks: [{}] as const,
      queries: { busy: { statement: 'SELECT 1' } },
      policy: { maxQueryRows: 10, maxDurationMs: 1000 },
      run: ({ lakehouse, signal }) =>
        lakehouse.queryAllById('busy', { limit: 1, signal }),
    },
  } satisfies DataOperations;
  const client = createDataClient({
    operations,
    lakehouse: {
      queryAllById: () =>
        Promise.reject(new DataSourceError('rate_limited', 429)),
    },
  });
  try {
    await expect(client.query('busy', {})).rejects.toThrow();
    expect(
      appDiagnostics
        .snapshot()
        .failures.filter(({ name }) => name.startsWith('busy'))
        .map(({ kind, code }) => ({ kind, code }))
    ).toEqual([
      { kind: 'query', code: 'source_rate_limited' },
      { kind: 'operation', code: 'source_rate_limited' },
    ]);
  } finally {
    appDiagnostics.clear('query', 'busy: busy');
    appDiagnostics.clear('operation', 'busy');
  }
});

test('a data source error keeps its host-side cause out of reports', async () => {
  const operations = {
    unavailable: {
      input: () => ({}),
      checks: [{}] as const,
      queries: { unavailable: { statement: 'SELECT 1' } },
      policy: { maxQueryRows: 10, maxDurationMs: 1000 },
      run: ({ lakehouse, signal }) =>
        lakehouse.queryAllById('unavailable', { limit: 1, signal }),
    },
  } satisfies DataOperations;
  const client = createDataClient({
    operations,
    lakehouse: {
      queryAllById: () =>
        Promise.reject(
          new DataSourceError('unavailable', 503, {
            cause: new Error('PRIVATE_HOST_CAUSE_SENTINEL'),
          })
        ),
    },
  });
  try {
    await expect(client.query('unavailable', {})).rejects.toThrow();
    const failures = appDiagnostics
      .snapshot()
      .failures.filter(({ name }) => name.startsWith('unavailable'));
    expect(failures.map(({ kind, message }) => ({ kind, message }))).toEqual([
      { kind: 'query', message: 'Data source unavailable (503).' },
      { kind: 'operation', message: 'Data source unavailable (503).' },
    ]);
    expect(JSON.stringify(failures)).not.toContain('PRIVATE_HOST_CAUSE');
  } finally {
    appDiagnostics.clear('query', 'unavailable: unavailable');
    appDiagnostics.clear('operation', 'unavailable');
  }
});

test('a failure whose name is shortened or redacted clears when it recovers', () => {
  for (const name of ['usage: token=abc123', 'x'.repeat(1_000)]) {
    appDiagnostics.record('query', name, new Error('Query failed'));
    expect(appDiagnostics.snapshot().failures).toHaveLength(1);
    appDiagnostics.clear('query', name);
    expect(appDiagnostics.snapshot().failures).toEqual([]);
  }
});
