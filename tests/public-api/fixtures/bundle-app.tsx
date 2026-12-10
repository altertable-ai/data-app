import { defineDataApp } from '@altertable/data-app';
import {
  createDataContext,
  createDataHooks,
  DataApp,
  ExternalLink,
  injectDataAppStyles,
  mountDataApp,
} from '@altertable/data-app-react';
import { useAppFilters } from '@altertable/data-app-react/ui';
import {
  createMessageClient,
  navigateNewTab,
  navigateNewWindow,
  navigateNewWindowOrTab,
  createDataClient,
  getDataAppTransport,
  getDataAppNavigation,
  DataAppError,
} from '@altertable/data-app/client';
import { connectionCheck, searchFilter } from '@altertable/data-app/contract';
import { Activity, useState } from 'react';

import { bridgeRoutes } from '@/tests/public-api/fixtures/bridge-routes';
import { literalLakehouse } from '@/tests/public-api/fixtures/literal-client';
const dataApp = defineDataApp({
  title: 'Embedded report',
  description: 'Explore embedded queries and host interactions.',
  scope: { organization: 'test', environment: 'prod' },
  appearance: { theme: 'system' },
  queries: {
    connection: {
      projections: { connection_check: { type: 'number' } } as const,
      statement: 'SELECT 1 AS connection_check',
      params: {},
    },
  },
});
const bridge = getDataAppTransport()!;
const data = createDataClient({
  operations: { connection: connectionCheck(dataApp.queries) },
});
const messages = createMessageClient(bridgeRoutes, bridge.request);
// The exported tables are literal, so they load without the host's query bridge.
const { defineView } = createDataHooks(
  createDataClient({
    operations: {
      counts: dataApp.defineOperation({
        policy: { maxQueryRows: 10 },
        async run() {
          return [
            { name: 'München, "East"', count: 0 },
            { name: 'Two\nlines', count: null },
          ];
        },
      }),
      summary: dataApp.defineOperation({
        policy: { maxQueryRows: 1 },
        async run() {
          return [{ total: 0 }];
        },
      }),
    },
    lakehouse: literalLakehouse,
  })
);
const reportContext = createDataContext(dataApp.queryNames)({
  description: 'Test report',
  glossary: { count: { term: 'Count', definition: 'Recorded count.' } },
});
const countsView = defineView({
  dataContext: reportContext,
  operation: 'counts',
});
const summaryView = defineView({
  dataContext: reportContext,
  operation: 'summary',
});
const counts = countsView.dataset({
  name: 'Counts',
  rowKey: row => row.name,
  columns: { name: {}, count: {} },
  evidence: { id: 'counts', glossaryIds: ['count'] },
});
const summary = summaryView.dataset({
  name: 'Summary',
  rowKey: row => row.total,
  columns: { total: {} },
  evidence: { id: 'summary', glossaryIds: ['count'] },
});
const variables = {
  period: searchFilter({ key: 'period', history: 'push' }),
};

function App() {
  const [crashed, setCrashed] = useState(false);
  const [reportVisible, setReportVisible] = useState(true);
  const state = useAppFilters(variables);
  const search = state.values.period ? `period=${state.values.period}` : '';
  const [result, setResult] = useState('');
  const [navigationResult, setNavigationResult] = useState('');
  const [content, setContent] = useState<
    'short' | 'long' | 'viewport' | 'scaled' | 'oscillating'
  >('short');
  if (crashed) throw new Error('Uncaught render failure');

  return (
    <DataApp
      view={countsView}
      summaryViews={[summaryView]}
      datasets={[counts, summary]}
      description="Report description"
      toolbarActions={<button>Custom toolbar action</button>}
      footerActions={<button>Custom footer action</button>}
    >
      <output aria-label="External navigation result">
        {navigationResult}
      </output>
      <button
        onClick={() => {
          void navigateNewTab('https://example.com/report').then(
            setNavigationResult,
            () => setNavigationResult('failed')
          );
        }}
      >
        Request new tab
      </button>
      <button
        onClick={() => {
          void navigateNewWindow('https://example.com/report').then(
            setNavigationResult,
            () => setNavigationResult('failed')
          );
        }}
      >
        Request new window
      </button>
      <button
        onKeyDown={event => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          void navigateNewWindowOrTab('https://example.com/report', event).then(
            setNavigationResult,
            () => setNavigationResult('failed')
          );
        }}
        onClick={event => {
          void navigateNewWindowOrTab('https://example.com/report', event).then(
            setNavigationResult,
            () => setNavigationResult('failed')
          );
        }}
      >
        Request from event
      </button>
      <button onClick={() => setReportVisible(value => !value)}>
        {reportVisible ? 'Hide report link' : 'Show report link'}
      </button>
      <Activity mode={reportVisible ? 'visible' : 'hidden'}>
        <ExternalLink href="https://example.com/report?source=widget">
          View full report
        </ExternalLink>
      </Activity>
      <ExternalLink href="https://denied.example/report">
        Denied report
      </ExternalLink>
      <ExternalLink href="javascript:alert(1)">Unsafe report</ExternalLink>
      <button onClick={() => setCrashed(true)}>Crash render</button>
      <button
        onClick={() =>
          setTimeout(() => {
            throw new Error('Delayed app failure');
          }, 0)
        }
      >
        Crash callback
      </button>
      <button
        onClick={() => {
          void Promise.reject(new Error('App promise failure'));
        }}
      >
        Reject promise
      </button>
      <output aria-label="App location" id="location">
        {search}
        {getDataAppNavigation()!.snapshot().hash}
      </output>
      <output aria-label="Query result" id="result">
        {result}
      </output>
      <button
        onClick={() => {
          void messages
            .request('test:echo', { period: 'last-7' })
            .then(value => setResult(JSON.stringify(value)));
        }}
      >
        Query
      </button>
      <button
        onClick={() => {
          void data
            .query('connection', {})
            .then(value => setResult(JSON.stringify(value)));
        }}
      >
        Data query
      </button>
      <button
        onClick={() => {
          void bridge.lakehouse
            .queryAllById('forbidden', {
              limit: 1,
              signal: new AbortController().signal,
            })
            .catch(error =>
              setResult(
                JSON.stringify({
                  publicError: error instanceof DataAppError,
                  code: error.code,
                })
              )
            );
        }}
      >
        Denied query
      </button>
      <button onClick={() => setContent('long')}>Show long content</button>
      <button onClick={() => setContent('short')}>Show short content</button>
      <button onClick={() => setContent('viewport')}>
        Show viewport-height content
      </button>
      <button onClick={() => setContent('scaled')}>
        Show proportional viewport content
      </button>
      <button onClick={() => setContent('oscillating')}>
        Show oscillating viewport content
      </button>
      {content !== 'short' && (
        <div
          style={{
            height:
              content === 'long'
                ? '2000px'
                : content === 'scaled'
                  ? '120dvh'
                  : content === 'oscillating'
                    ? 'calc(1600px - 100dvh)'
                    : '100dvh',
          }}
          aria-hidden
        />
      )}
      <button onClick={() => state.set('period', '')}>Clear filter</button>
      <button onClick={() => state.set('period', 'last-7')}>Last 7 days</button>
    </DataApp>
  );
}

injectDataAppStyles();

mountDataApp({
  app: dataApp,
  component: App,
});

let controller: AbortController;
for (const action of ['Concurrent queries', 'Wait for query', 'Cancel query']) {
  const button = document.createElement('button');
  button.textContent = action;
  // Test controls wrap on a phone, so they keep the 24px minimum target themselves.
  button.style.minBlockSize = '24px';
  button.addEventListener('click', () => {
    const result = document.getElementById('transport-result')!;
    if (action === 'Cancel query') {
      controller.abort();
      return;
    }
    if (action === 'Concurrent queries') {
      void Promise.all(
        Array.from({ length: 50 }, (_, index) =>
          messages.request('test:echo', { period: String(index) })
        )
      ).then(values => {
        result.textContent = JSON.stringify(values);
      });
      return;
    }
    controller = new AbortController();
    void messages
      .request('test:wait', 1, { signal: controller.signal })
      .catch(error => {
        result.textContent =
          error.name === 'AbortError' ? error.name : (error.code ?? error.name);
      });
  });
  document.body.append(button);
}

const transportResult = document.createElement('output');
transportResult.id = 'transport-result';
transportResult.setAttribute('aria-label', 'Transport result');
document.body.append(transportResult);
