import { defineDataApp } from '@altertable/data-app';
import {
  createDataContext,
  createDataHooks,
  DataApp,
  DataSection,
  injectDataAppStyles,
  mountDataApp,
  Stack,
} from '@altertable/data-app-react';
import { DataWidget } from '@altertable/data-app-react/ui';
import {
  searchFilter,
  type DataOperation,
  type FilterInput,
} from '@altertable/data-app/contract';
import { Component, type ReactNode } from 'react';

import { createTransportFixtureClient } from '@/tests/public-api/fixtures/transport-client';

const regionFilters = {
  region: searchFilter({ key: 'region', label: 'Region', defaultValue: '' }),
};
type RegionCount = DataOperation<
  FilterInput<typeof regionFilters>,
  { count: number }
> & { filters: typeof regionFilters };
type Operations = {
  summary: RegionCount;
  trend: RegionCount;
  breakdown: RegionCount;
};
const operationFilters = {
  summary: regionFilters,
  trend: regionFilters,
  breakdown: regionFilters,
};

/** The transport stands in for the network and records each request as `name:region`.
 * `?failing=<operation>`, or later `document.body.dataset.failing`, makes that operation fail. */
async function transport(name: string, input: unknown) {
  const { region } = input as FilterInput<typeof regionFilters>;
  const requests = document.body.dataset.requests;
  document.body.dataset.requests = [requests, `${name}:${region}`]
    .filter(Boolean)
    .join(' ');
  const failing =
    document.body.dataset.failing ??
    new URLSearchParams(location.search).get('failing');
  if (failing === name) return { status: 503, body: {} };
  return {
    status: 200,
    body: {
      data: { count: region.length },
      requestId: `${name}:${region}`,
      queriedAt: '2026-11-05T00:00:00Z',
      queryIds: [],
      queries: [{ name, statement: `SELECT ${name}` }],
    },
  };
}
const search = new URLSearchParams(location.search);
const { defineView } = createDataHooks(
  createTransportFixtureClient<Operations>({
    filters: operationFilters,
    transport,
  })
);
/** `?other-client` declares the breakdown view on a second client, whose filter
 * controls `<DataApp>` does not own. */
const breakdownHooks = search.has('other-client')
  ? createDataHooks(
      createTransportFixtureClient<Operations>({
        filters: operationFilters,
        transport,
      })
    )
  : { defineView };
const dataContext = createDataContext({
  summary: 'summary',
  trend: 'trend',
  breakdown: 'breakdown',
})({ description: 'One operation per section', glossary: {} });

const sectionOptions = {
  dataContext,
  describeInput: ({ region }: { region: string }) => region || 'all regions',
};
const summaryView = defineView({
  ...sectionOptions,
  operation: 'summary',
  emptyFallback: { title: 'No summary' },
});
const trendView = defineView({
  ...sectionOptions,
  operation: 'trend',
  emptyFallback: { title: 'No trend' },
});
const breakdownView = breakdownHooks.defineView({
  ...sectionOptions,
  operation: 'breakdown',
  emptyFallback: { title: 'No breakdown' },
});

type RegionResultProps = { title: string; region: string };

function RegionResult({ title, region }: RegionResultProps) {
  return (
    <output aria-label={`${title} result`}>
      {title} for {region || 'all regions'}
    </output>
  );
}
type LettersProps = { count: number };

/** Cannot draw the four letters of `west`. */
function Letters({ count }: LettersProps) {
  if (count === 4) throw new Error('Cannot draw four letters');
  return <p>{count} letters</p>;
}
const summaryContent = summaryView.content(
  result =>
    !result.loading && (
      <>
        <RegionResult title="Summary" {...result.input} />
        <DataWidget title="Region letters">
          <Letters count={result.data.count} />
        </DataWidget>
      </>
    )
);
const trendContent = trendView.content(result => (
  <DataWidget
    title="Regional trend"
    evidence={{ id: 'trend', queryNames: ['trend'] }}
    reading={
      result.loading
        ? { loading: true }
        : { loading: false, value: result.input.region }
    }
    isEmpty={() => false}
    emptyFallback={{ title: 'No trend' }}
  >
    {region => <RegionResult title="Trend" region={region} />}
  </DataWidget>
));
const breakdownContent = breakdownView.content(
  result =>
    !result.loading && <RegionResult title="Breakdown" {...result.input} />
);

export const dataApp = defineDataApp({
  title: 'Lazy sections',
  description:
    'Each section runs its own operation when it nears the viewport.',
  scope: { organization: 'test', environment: 'test' },
  queries: {},
});

const breakdownCounts = breakdownView.dataset({
  name: 'Breakdown',
  select: data => [data],
  rowKey: () => 'breakdown',
  columns: { count: { value: row => row.count } },
  evidence: { id: 'breakdown', queryNames: ['breakdown'] },
});

/** `?summary` lets the export read the far-away breakdown section. */
const summarizesBreakdown = search.has('summary');

/** Shows authoring invariants as text so tests can read them. */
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

function App() {
  const sections = (
    <Stack>
      <DataSection content={summaryContent} label="Summary section" />
      <DataSection content={trendContent} label="Trend section" />
      <div style={{ height: '300vh' }} />
      <DataSection content={breakdownContent} label="Breakdown section" />
    </Stack>
  );
  return (
    <AuthoringBoundary>
      {summarizesBreakdown ? (
        <DataApp
          view={summaryView}
          summaryViews={[breakdownView]}
          datasets={[breakdownCounts]}
        >
          {sections}
        </DataApp>
      ) : (
        <DataApp view={summaryView}>{sections}</DataApp>
      )}
    </AuthoringBoundary>
  );
}
injectDataAppStyles();
mountDataApp({ app: dataApp, component: App });
