import {
  defineOperation,
  facetFilter,
  type DimensionOption,
} from '@altertable/data-app/contract';
import type { TransportResponse } from '@altertable/data-app/contract';
import { useState } from 'react';

import { createDataHooks } from '@/packages/data-app-react/src/hooks.ts';
import { createDataContext as registerContext } from '@/packages/data-app-react/src/ui/data-context.ts';
import {
  useDeclaredResult,
  getViewDefinition,
  type ClientFilters,
} from '@/packages/data-app-react/src/view-runtime.tsx';
import { createTransportFixtureClient } from '@/tests/public-api/fixtures/transport-client';

const context = registerContext({})({
  description: 'Fixture context',
  glossary: {},
});

const policy = { maxQueryRows: 10, maxDurationMs: 1000 };
const category = facetFilter({
  key: 'category',
  label: 'Category',
  valueType: 'string',
  selectionMode: 'single',
  options: 'facet',
});
const operations = {
  metric: defineOperation({
    queries: {},
    filters: { category },
    policy,
    async run() {
      return 1;
    },
  }),
  facet: defineOperation({
    queries: {},
    policy,
    async run(): Promise<DimensionOption<string>[]> {
      return [];
    },
  }),
};
const pending = new Map<string, (response: TransportResponse) => void>();

function createFixtureClient(id: string) {
  const calls = new Map<string, number>();

  return createTransportFixtureClient<typeof operations>({
    filters: { metric: operations.metric.filters },
    transport(name, _, signal) {
      calls.set(name, (calls.get(name) ?? 0) + 1);
      document.body.setAttribute(
        `data-${id}-${name}-calls`,
        String(calls.get(name))
      );
      if (name === 'facet')
        return Promise.resolve(
          response([{ value: id, label: `${id.toUpperCase()} category` }])
        );

      return new Promise((resolve, reject) => {
        function abort() {
          pending.delete(id);
          document.body.setAttribute(`data-${id}-aborted`, 'true');
          reject(signal?.reason);
        }
        signal?.addEventListener('abort', abort, { once: true });
        pending.set(id, value => {
          signal?.removeEventListener('abort', abort);
          pending.delete(id);
          resolve(value);
        });
      });
    },
  });
}

function response(data: unknown): TransportResponse {
  return {
    status: 200,
    body: { data, requestId: 'fixture', queriedAt: 'now', queryIds: [] },
  };
}

const clientA = createFixtureClient('a');
const hooksA = createDataHooks(clientA);
const hooksAAgain = createDataHooks(clientA);
const hooksB = createDataHooks(createFixtureClient('b'));
// Each client loads the category facet through its own transport.
const viewsByHooks = new Map(
  [hooksA, hooksAAgain, hooksB].map(hooks => [
    hooks,
    hooks.defineView({
      dataContext: context,
      operation: 'metric',
      isEmpty() {
        return false;
      },
      emptyFallback: { title: 'No data' },
      describeInput() {
        return 'All categories';
      },
    }),
  ])
);

type PanelProps = { id: string; hooks: typeof hooksA };

function Panel({ id, hooks }: PanelProps) {
  const view = viewsByHooks.get(hooks)!;
  const result = useDeclaredResult(view);
  const { clientFilters } = getViewDefinition(view) as {
    clientFilters: ClientFilters;
  };
  const { searchControls, filterControls } = clientFilters.useControls();

  return (
    <section data-testid={id}>
      <p data-testid="value">{result.snapshot?.data ?? 'pending'}</p>
      {searchControls}
      {filterControls}
      <button onClick={() => void result.cancel()}>Cancel</button>
    </section>
  );
}

export function ClientCacheApp() {
  const [swapped, setSwapped] = useState(false);

  return (
    <>
      <Panel id="a" hooks={swapped ? hooksB : hooksA} />
      <Panel id="a-again" hooks={hooksAAgain} />
      <Panel id="b" hooks={hooksB} />
      <button onClick={() => setSwapped(true)}>Switch A client</button>
      <button onClick={() => pending.get('a')?.(response(11))}>
        Resolve A
      </button>
      <button onClick={() => pending.get('b')?.(response(22))}>
        Resolve B
      </button>
    </>
  );
}
