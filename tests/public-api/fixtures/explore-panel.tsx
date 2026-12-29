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
} from '@altertable/data-app/contract';

const app = defineDataApp({
  title: 'Explore panel',
  description: 'Explore revenue by region and day.',
  scope: { organization: 'test', environment: 'test' },
  queries: {
    sales: {
      statement: 'SELECT sales',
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
/** West of UTC, so a day read in the wrong zone lands on its neighbor. */
const period = dateTimeRangeFilter({
  key: 'period',
  label: 'Period',
  timeZone: 'America/New_York',
  defaultValue: { from: new Date('2026-03-01'), to: new Date('2026-03-04') },
});
const facts = ['2026-03-01', '2026-03-02', '2026-03-03'].flatMap((day, index) =>
  [
    { region: 'eu', revenue: 100 },
    { region: 'us', revenue: 10 },
  ].map(fact => ({ ...fact, day, revenue: fact.revenue + index }))
);
type Fact = (typeof facts)[number];

const client = createDataClient({
  operations: {
    sales: app.defineOperation({
      filters: { region, period },
      policy: { maxQueryRows: 200, maxDurationMs: 10_000 },
      async run({ query }, input) {
        await query('sales');
        const { runs = '0' } = document.body.dataset;
        document.body.dataset.runs = String(Number(runs) + 1);
        if (document.body.dataset.fail) throw new Error('Sales unavailable');
        const { from, to } = input.period.range;
        const members =
          input.region.kind === 'all'
            ? undefined
            : input.region.members.map(member =>
                member.kind === 'value' ? member.value : null
              );
        return facts.filter(
          fact =>
            new Date(fact.day) >= from &&
            new Date(fact.day) < to &&
            (!members || members.includes(fact.region))
        );
      },
    }),
  },
  lakehouse: {
    async queryAllById() {
      return { columns: [], rows: [] };
    },
  },
});
const { defineView } = createDataHooks(client);
const sales = defineView({
  operation: 'sales',
  dataContext: createDataContext({ sales: 'sales' })({
    description: 'Sales',
    glossary: {
      revenue: {
        term: 'Revenue',
        definition: 'Paid sales.',
        queryNames: ['sales'],
      },
      refunds: {
        term: 'Refunds',
        definition: 'Returned sales.',
        queryNames: ['sales'],
      },
    },
  }),
});
function total(rows: readonly Fact[]) {
  return rows.reduce((sum, row) => sum + row.revenue, 0);
}
const evidence = { id: 'sales', glossaryIds: ['revenue'] } as const;
const revenue = sales.metric(
  {
    id: 'revenue',
    glossaryId: 'revenue',
    label: 'Revenue',
    format: { kind: 'count' },
  },
  rows => ({ current: total(rows) })
);
/** Read by the same query, but about something else. */
const refunds = sales.metric(
  {
    id: 'refunds',
    glossaryId: 'refunds',
    label: 'Refunds',
    format: { kind: 'count' },
  },
  () => ({ current: 0 })
);
const regions = sales.dataset({
  name: 'Revenue by region',
  select: rows =>
    ['eu', 'us'].flatMap(id => {
      const own = rows.filter(row => row.region === id);
      return own.length ? [{ region: id, revenue: total(own) }] : [];
    }),
  rowKey: row => row.region,
  columns: { region: { filter: 'region' }, revenue: {} },
  evidence,
});
const days = sales.dataset({
  name: 'Revenue by day',
  select: rows =>
    [...new Set(rows.map(row => row.day))].map(day => ({
      day,
      revenue: total(rows.filter(row => row.day === day)),
    })),
  rowKey: row => row.day,
  columns: { day: { filter: 'period' }, revenue: {} },
  evidence,
});
const sold = sales.dataset({
  name: 'Sales',
  rowKey: row => `${row.day} ${row.region}`,
  columns: {
    day: { filter: 'period' },
    region: { filter: 'region' },
    revenue: {},
  },
  evidence,
});

type RegionRow = { region: string; revenue: number };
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
      id="region"
      label="region"
      value="revenue"
      itemActions={itemActions}
    />
  );
}

const content = sales.content(source => (
  <>
    <MetricWidget metric={revenue} source={source} />
    <MetricWidget metric={refunds} source={source} />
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
    <VisualizationWidget dataset={days} source={source}>
      {(rows, actions) => (
        <LineChart
          ariaLabel="Revenue by day"
          unit="USD"
          items={rows.map(row => ({
            ...row,
            id: row.day,
            label: row.day,
            value: row.revenue,
          }))}
          itemActions={actions}
        />
      )}
    </VisualizationWidget>
    <TableWidget dataset={sold} source={source} />
  </>
));

function App() {
  return (
    <DataApp view={sales} datasets={[regions, days, sold]}>
      <DataSection content={content} />
    </DataApp>
  );
}
injectDataAppStyles();
mountDataApp({ app, component: App });
