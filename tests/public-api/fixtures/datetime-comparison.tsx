import { defineDataApp } from '@altertable/data-app';
import {
  createDataContext,
  createDataHooks,
  DataApp,
  DataSection,
  MetricWidget,
  VisualizationWidget,
  injectDataAppStyles,
  mountDataApp,
} from '@altertable/data-app-react';
import { Chart } from '@altertable/data-app-react/ui';
import { createDataClient } from '@altertable/data-app/client';
import {
  dateTimeRangeFilter,
  resolvedDateTimeRangeParams,
} from '@altertable/data-app/contract';

const period = dateTimeRangeFilter({
  key: 'period',
  defaultValue: '7d',
  minDate: '2026-06-01',
  maxRangeDays: 31,
  completeDays: false,
  comparison: 'off',
});
const dataApp = defineDataApp({
  title: 'Datetime comparisons',
  dateFormatting: {
    locale: new URLSearchParams(location.search).get('locale') ?? 'en-US',
  },
  description: 'Compare absolute or relative reporting intervals.',
  scope: { organization: 'test', environment: 'test' },
  queries: {
    current: {
      statement:
        'SELECT 12 AS count WHERE CAST($window_from AS TIMESTAMP) < CAST($window_to AS TIMESTAMP)',
      params: {
        window_from: { type: 'string' },
        window_to: { type: 'string' },
      },
      projections: { count: { type: 'number' } },
    },
    previous: {
      statement:
        'SELECT 6 AS count WHERE CAST($window_from AS TIMESTAMP) < CAST($window_to AS TIMESTAMP)',
      params: {
        window_from: { type: 'string' },
        window_to: { type: 'string' },
      },
      projections: { count: { type: 'number' } },
    },
  },
});
const events = dataApp.defineOperation({
  filters: { period },
  policy: { maxQueryRows: 1, maxDurationMs: 1000 },
  async run({ query }, input) {
    const current = await query(
      'current',
      resolvedDateTimeRangeParams(input.period.range, 'window')
    );
    const previous = input.period.comparison
      ? await query(
          'previous',
          resolvedDateTimeRangeParams(input.period.comparison, 'window')
        )
      : null;
    return {
      current: current.rows[0]!.count,
      previous: previous?.rows[0]?.count,
    };
  },
});
const client = createDataClient({
  operations: { events },
  lakehouse: {
    async queryAllById(queryId, { params }) {
      if (!params?.window_from || !params?.window_to)
        throw new Error('Datetime bounds not bound');
      return {
        columns: [{ name: 'count' }],
        rows: [[queryId === 'current' ? 12 : 6]],
      };
    },
  },
});
const context = createDataContext(events.queryNames)({
  description: 'Events in the selected period',
  glossary: {
    events: {
      term: 'Events',
      definition: 'Event count',
      queryNames: ['current', 'previous'],
    },
  },
});
const { defineView } = createDataHooks(client);
const view = defineView({ operation: 'events', dataContext: context });
const metric = view.metric(
  { id: 'events', glossaryId: 'events', format: { kind: 'count' } },
  data => data
);
const dataset = view.dataset({
  name: 'Events',
  select: data => [data],
  rowKey: () => 'events',
  columns: { current: { value: row => row.current } },
  evidence: { id: 'events', queryNames: ['current', 'previous'] },
});
const hourly = view.dataset({
  name: 'Hourly events',
  select: () =>
    Array.from({ length: 24 }, (_, hour) => ({
      hour: new Date(Date.UTC(2026, 6, 8, hour)),
      count: 10 + hour,
    })),
  rowKey: row => row.hour.toISOString(),
  columns: { count: { value: row => row.count } },
  evidence: { id: 'events', queryNames: ['current'] },
});
const content = view.content(source => (
  <>
    <MetricWidget source={source} metric={metric} />
    <VisualizationWidget dataset={hourly} source={source}>
      {rows => (
        <>
          <Chart
            ariaLabel="Hourly events"
            rows={rows}
            x="hour"
            series={[{ id: 'count', label: 'Events', value: 'count' }]}
          />
          <Chart
            ariaLabel="Hourly events in New York"
            // The same clock hours as above, as instants four hours later.
            rows={rows.map(row => ({
              ...row,
              hour: new Date(row.hour.getTime() + 4 * 3_600_000),
            }))}
            x="hour"
            timeZone="America/New_York"
            series={[{ id: 'count', label: 'Events', value: 'count' }]}
          />
        </>
      )}
    </VisualizationWidget>
    {!source.loading && (
      <output
        aria-label="Applied comparison"
        style={{ overflowWrap: 'anywhere' }}
      >
        {JSON.stringify(source.input.period)}
      </output>
    )}
  </>
));
function App() {
  return (
    <DataApp view={view} datasets={[dataset, hourly]}>
      <DataSection content={content} />
    </DataApp>
  );
}
injectDataAppStyles();
mountDataApp({ app: dataApp, component: App });
