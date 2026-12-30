import { defineDataApp } from '@altertable/data-app';
import {
  createDataContext,
  createDataHooks,
  DataApp,
  DataSection,
  injectDataAppStyles,
  MetricWidget,
  mountDataApp,
  TableWidget,
  VisualizationWidget,
} from '@altertable/data-app-react';
import {
  LineChart,
  RankedList,
  type ItemActions,
} from '@altertable/data-app-react/ui';
import { createDataClient } from '@altertable/data-app/client';
import {
  dateTimeRangeFilter,
  dimensionFilter,
  type DateTimeRangeInput,
  type DimensionSelection,
} from '@altertable/data-app/contract';

const app = defineDataApp({
  title: 'Explore panel',
  description: 'Explore revenue by region and day.',
  scope: { organization: 'test', environment: 'test' },
  queries: {
    sales: {
      statement: 'SELECT sales',
      maxAge: '1h',
      params: {},
      projections: { sales: { type: 'number' } },
    },
  },
});
const region = dimensionFilter<string>({
  key: 'region',
  label: 'Region',
  valueType: 'string',
  selectionMode: 'single',
  options: [
    { value: 'eu', label: 'Europe' },
    { value: 'us', label: 'America' },
  ],
});
const channel = dimensionFilter<string>({
  key: 'channel',
  label: 'Channel',
  valueType: 'string',
  selectionMode: 'single',
  options: [
    { value: 'web', label: 'Web' },
    { value: 'ads', label: 'Ads' },
  ],
});
/** West of UTC, so a day read in the wrong zone lands on its neighbor. */
const period = dateTimeRangeFilter({
  key: 'period',
  label: 'Period',
  timeZone: 'America/New_York',
  comparison: 'off',
  defaultValue: { from: new Date('2026-03-01'), to: new Date('2026-03-04') },
});
const filters = { region, channel, period };
/** Ads started on March 1; nothing else changed. */
const facts = [
  ['2026-02-22', '2026-02-23', '2026-02-24'],
  ['2026-02-26', '2026-02-27', '2026-02-28'],
  ['2026-03-01', '2026-03-02', '2026-03-03'],
]
  .flat()
  .flatMap((day, position) => {
    const index = position % 3;
    return [
      { day, region: 'eu', channel: 'web', revenue: 60 },
      { day, region: 'us', channel: 'web', revenue: 10 + index },
      ...(day >= '2026-03'
        ? [{ day, region: 'eu', channel: 'ads', revenue: 40 + index }]
        : []),
    ];
  });
type Fact = (typeof facts)[number];
type Dimension = 'region' | 'channel' | 'day';
type Input = {
  region: DimensionSelection<string>;
  channel: DimensionSelection<string>;
  period: DateTimeRangeInput;
};

const policy = { maxQueryRows: 200, maxDurationMs: 10_000 };
const operations = {
  totals: app.defineOperation({
    filters,
    policy,
    async run({ query }, input) {
      await query('sales');
      const { current, previous } = read('totals', input);
      return { current: total(current), previous: previous && total(previous) };
    },
  }),
  regions: app.defineOperation({
    filters,
    policy,
    async run({ query }, input) {
      await query('sales');
      return split('regions', input, 'region');
    },
  }),
  channels: app.defineOperation({
    filters,
    policy,
    async run({ query }, input) {
      await query('sales');
      return split('channels', input, 'channel');
    },
  }),
  days: app.defineOperation({
    filters,
    policy,
    async run({ query }, input) {
      await query('sales');
      return split('days', input, 'day');
    },
  }),
  sold: app.defineOperation({
    filters,
    policy,
    async run({ query }, input) {
      await query('sales');
      return read('sold', input).current;
    },
  }),
};

/** Counts each operation's runs on the body, and fails the ones it names. */
function read(name: string, input: Input) {
  const { dataset } = document.body;
  dataset.runs = [dataset.runs, name].filter(Boolean).join(' ');
  if (dataset.fail?.split(' ').includes(name))
    throw new Error('Sales unavailable');
  function within({ from, to }: Input['period']['range']) {
    return facts.filter(
      fact =>
        new Date(fact.day) >= from &&
        new Date(fact.day) < to &&
        keeps(input.region, fact.region) &&
        keeps(input.channel, fact.channel)
    );
  }
  const { range, comparison } = input.period;
  return {
    current: within(range),
    previous: comparison ? within(comparison) : undefined,
  };
}
function keeps(selection: Input['region'], value: string) {
  return (
    selection.kind === 'all' ||
    selection.members.some(
      member => member.kind === 'value' && member.value === value
    )
  );
}
function split(name: string, input: Input, by: Dimension) {
  const { current, previous } = read(name, input);
  const members = new Set(
    [...current, ...(previous ?? [])].map(fact => fact[by])
  );
  return [...members].map(member => ({
    member,
    revenue: total(current.filter(fact => fact[by] === member)),
    // As a SQL count, 0 rather than missing when there is no comparison.
    before: total((previous ?? []).filter(fact => fact[by] === member)),
  }));
}
function total(rows: readonly Fact[]) {
  return rows.reduce((sum, row) => sum + row.revenue, 0);
}

const client = createDataClient({
  operations,
  lakehouse: {
    async queryAllById() {
      return { columns: [], rows: [] };
    },
  },
});
const { defineView } = createDataHooks(client);
const dataContext = createDataContext({ sales: 'sales' })({
  description: 'Sales',
  glossary: {
    region: {
      term: 'Region',
      definition: 'Where a sale was made.',
      queryNames: ['sales'],
    },
    revenue: {
      term: 'Revenue',
      definition: 'Paid sales.',
      queryNames: ['sales'],
    },
    average: {
      term: 'Average sale',
      definition: 'Revenue per sale.',
      queryNames: ['sales'],
    },
    refunds: {
      term: 'Refunds',
      definition: 'Returned sales.',
      queryNames: ['sales'],
    },
  },
});
const totals = defineView({ operation: 'totals', dataContext });
const regionView = defineView({ operation: 'regions', dataContext });
const channelView = defineView({ operation: 'channels', dataContext });
const dayView = defineView({ operation: 'days', dataContext });
const soldView = defineView({ operation: 'sold', dataContext });
const revenue = totals.metric(
  {
    id: 'revenue',
    glossaryId: 'revenue',
    label: 'Revenue',
    format: { kind: 'count' },
  },
  data => data
);
/** No breakdown measures it. */
const refunds = totals.metric(
  {
    id: 'refunds',
    glossaryId: 'refunds',
    label: 'Refunds',
    format: { kind: 'count' },
  },
  () => ({ current: 0 })
);
/** An average, which is not the sum of its parts. */
const average = totals.metric(
  {
    id: 'average',
    glossaryId: 'average',
    label: 'Average sale',
    format: { kind: 'count' },
  },
  () => ({ current: 37, previous: 35 })
);
const search = new URLSearchParams(location.search);
type Part = { revenue: number; before: number };
const measure = {
  glossaryId: 'revenue',
  value: (row: Part) => row.revenue,
  format: { kind: 'count' },
  previous: (row: Part) => row.before,
} as const;
const regions = regionView.dataset({
  name: 'Revenue by region',
  rowKey: row => row.member,
  columns: {
    region: {
      value: row => row.member,
      filter: 'region',
      glossaryId: 'region',
    },
    revenue: measure,
  },
  evidence: { id: 'regions', glossaryIds: ['revenue'] },
});
/** Has no widget, so only a panel can run it. */
const channels = channelView.dataset({
  name: 'Revenue by channel',
  rowKey: row => row.member,
  columns: {
    channel: {
      value: row => row.member,
      filter: 'channel',
      // As when a query returns the names of the IDs it groups by.
      ...(search.has('named') && {
        cell: (row: { member: string }) => `Channel ${row.member}`,
      }),
    },
    revenue: measure,
    average: {
      glossaryId: 'average',
      value: row => (row.member === 'web' ? 36 : 41),
      format: { kind: 'count' },
      previous: row => (row.member === 'web' ? 35 : 0),
    },
  },
  evidence: { id: 'channels', glossaryIds: ['revenue'] },
});
/** More ways to split revenue than a panel shows, when a test asks for them. */
const extras = Array.from(
  { length: Number(search.get('extras')) },
  (_, index) =>
    channelView.dataset({
      name: `Extra ${index}`,
      rowKey: row => row.member,
      columns: {
        channel: { value: row => row.member, filter: 'channel' },
        revenue: measure,
      },
      evidence: { id: `extra-${index}`, glossaryIds: ['revenue'] },
    })
);
const days = dayView.dataset({
  name: 'Revenue by day',
  rowKey: row => row.member,
  columns: {
    day: { value: row => row.member, filter: 'period' },
    revenue: { glossaryId: 'revenue' },
  },
  evidence: { id: 'days', glossaryIds: ['revenue'] },
});
/** Splits revenue by two columns at once, which a panel cannot list. */
const ambiguous = soldView.dataset({
  name: 'Revenue by day and region',
  rowKey: row => `${row.day} ${row.region} ${row.channel}`,
  columns: {
    day: { filter: 'period' },
    region: { filter: 'region' },
    revenue: { glossaryId: 'revenue', format: { kind: 'count' } },
  },
  evidence: { id: 'ambiguous', glossaryIds: ['revenue'] },
});
const sold = soldView.dataset({
  name: 'Sales',
  rowKey: row => `${row.day} ${row.region} ${row.channel}`,
  columns: {
    day: { filter: 'period' },
    region: { filter: 'region' },
    revenue: {},
  },
  // It names its region column first, which no number measures.
  evidence: { id: 'sold', glossaryIds: ['region', 'revenue'] },
});

type RegionRow = Part & { member: string };
type RegionListProps = {
  label: string;
  rows: readonly RegionRow[];
  itemActions: ItemActions<RegionRow>;
};
function RegionList({ label, rows, itemActions }: RegionListProps) {
  return (
    <RankedList
      ariaLabel={label}
      rows={rows}
      id="member"
      label="member"
      value="revenue"
      itemActions={itemActions}
    />
  );
}

const totalsContent = totals.content(source => (
  <>
    <MetricWidget metric={revenue} source={source} />
    <MetricWidget metric={refunds} source={source} />
    <MetricWidget metric={average} source={source} />
  </>
));
const regionContent = regionView.content(
  source => (
    <VisualizationWidget
      dataset={regions}
      source={source}
      viewLabel="Region display"
      views={[
        {
          id: 'list',
          label: 'List',
          render: (rows, actions) => (
            <RegionList label="Region list" rows={rows} itemActions={actions} />
          ),
        },
        {
          id: 'other',
          label: 'Other',
          render: (rows, actions) => (
            <RegionList
              label="Other region list"
              rows={rows}
              itemActions={actions}
            />
          ),
        },
      ]}
    />
  ),
  { id: 'region-list' }
);
/** A second widget over the same dataset. */
const regionTableContent = regionView.content(source => (
  <TableWidget dataset={regions} source={source} title="Region table" />
));
const dayContent = dayView.content(source => (
  <VisualizationWidget dataset={days} source={source}>
    {(rows, actions) => (
      <LineChart
        ariaLabel="Revenue by day"
        unit="USD"
        items={rows.map(row => ({
          ...row,
          id: row.member,
          label: row.member,
          value: row.revenue,
        }))}
        itemActions={actions}
      />
    )}
  </VisualizationWidget>
));
const soldContent = soldView.content(source => (
  <TableWidget dataset={sold} source={source} />
));

function App() {
  return (
    <DataApp
      view={totals}
      summaryViews={[regionView, dayView, soldView]}
      explore={[
        revenue,
        refunds,
        average,
        regions,
        channels,
        days,
        ...extras,
        ...(search.has('unmatched') ? [sold] : []),
        ...(search.has('ambiguous') ? [ambiguous] : []),
      ]}
    >
      <DataSection content={totalsContent} />
      <DataSection content={regionContent} />
      {search.has('twin') && <DataSection content={regionTableContent} />}
      <DataSection content={dayContent} />
      <DataSection content={soldContent} />
    </DataApp>
  );
}
injectDataAppStyles();
mountDataApp({ app, component: App });
