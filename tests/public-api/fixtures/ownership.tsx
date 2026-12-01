import { defineDataApp } from '@altertable/data-app';
import {
  createDataHooks,
  createDataContext,
  DataApp,
  DataSection,
  MetricWidget,
  TableWidget,
  mountDataApp,
  injectDataAppStyles,
} from '@altertable/data-app-react';
import {
  searchFilter,
  type DataOperation,
  type FilterInput,
} from '@altertable/data-app/contract';
import { Component, useState, type ReactNode } from 'react';

import { createTransportFixtureClient } from '@/tests/public-api/fixtures/transport-client';
const dataApp = defineDataApp({
  title: 'Binding ownership',
  description: 'Verify that displayed bindings follow their owning view.',
  scope: { organization: 'test', environment: 'test' },
  queries: {},
});
const context = createDataContext({ rows: 'rows' })({
  description: 'Same-shaped views with separate ownership',
  glossary: {
    count: { term: 'Count', definition: 'Measured rows', queryNames: ['rows'] },
  },
});
const rowFilters = {
  search: searchFilter({ key: 'q', label: 'Search rows' }),
};
const { defineView } = createDataHooks(
  createTransportFixtureClient<{
    rows: DataOperation<FilterInput<typeof rowFilters>, number> & {
      filters: typeof rowFilters;
    };
  }>({
    filters: { rows: rowFilters },
    async transport() {
      return {
        status: 200,
        body: {
          data: 7,
          requestId: 'rows',
          queriedAt: '2026-10-07T00:00:00Z',
          queryIds: [],
          queries: [],
        },
      };
    },
  })
);
function declareView() {
  const view = defineView({ dataContext: context, operation: 'rows' });
  const dataset = view.dataset({
    name: 'Rows',
    select: count => [{ count }],
    suggestions: { title: row => String(row.count) },
    rowKey: () => 'count',
    columns: { count: { value: row => row.count } },
    evidence: { id: 'rows', glossaryIds: ['count'] },
  });
  const metric = view.metric(
    {
      id: 'count',
      label: 'Count',
      glossaryId: 'count',
      format: { kind: 'count' },
    },
    // @ts-expect-error Exercise the runtime guard for unchecked comparison selectors.
    count => ({
      current: count,
      ...(new URLSearchParams(location.search).get('binding') === 'comparison'
        ? { previous: 0 }
        : {}),
    })
  );
  return { view, dataset, metric };
}
const own = declareView();
const other = declareView();
const search = new URLSearchParams(location.search);
const binding = search.get('binding');
const findingCount = Number(search.get('findings') ?? 1);
/** Hides every finding, or only the second. */
const hidden = search.get('hidden');
const content = own.view.content(source => (
  <>
    <MetricWidget
      metric={binding === 'metric' ? other.metric : own.metric}
      source={source}
    />
    <TableWidget
      title="Rows"
      dataset={binding === 'dataset' ? other.dataset : own.dataset}
      source={source}
    />
  </>
));
class AuthoringBoundary extends Component<
  { children: ReactNode },
  { message: string }
> {
  override state = { message: '' };
  static getDerivedStateFromError(error: Error) {
    return { message: error.message };
  }
  override render() {
    return this.state.message ? (
      <p role="alert">{this.state.message}</p>
    ) : (
      this.props.children
    );
  }
}
function declareFinding(index: number) {
  const { view, metric } = binding === 'story-view' ? other : own;
  return view.finding({
    id: binding === 'story-id' ? 'count' : `count-${index + 1}`,
    evidence:
      binding === 'story-metric'
        ? other.metric
        : binding === 'story-dataset'
          ? other.dataset
          : metric,
    present(snapshot) {
      if (hidden === 'all' || (hidden === 'second' && index === 1)) return null;
      return {
        headline: `Measured count ${index + 1}`,
        context: 'Count from the displayed view',
        visual: <MetricWidget metric={metric} source={snapshot} />,
        visualKind: 'metric',
      };
    },
  });
}
function Report() {
  // Declared while rendering so the boundary can show declaration errors.
  const [story] = useState(() =>
    Array.from({ length: findingCount }, (_, index) => declareFinding(index))
  );
  return (
    <DataApp
      view={own.view}
      datasets={[
        ['export', 'search-suggestions'].includes(binding ?? '')
          ? other.dataset
          : own.dataset,
      ]}
      story={story}
    >
      <DataSection content={content} />
    </DataApp>
  );
}
function App() {
  return (
    <AuthoringBoundary>
      <Report />
    </AuthoringBoundary>
  );
}
injectDataAppStyles();
mountDataApp({ app: dataApp, component: App });
