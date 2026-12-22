import {
  AreaChart,
  BarChart,
  BeeswarmChart,
  ChartLegend,
  ComposedChart,
  LineChart,
  PieChart,
  VisualizationProvider,
  WorldMap,
  WorldMapZoomControls,
  type ComposedChartProps,
  type LineChartProps,
  type MenuAction,
  type VisualizationProviderProps,
} from '@altertable/data-app-react/ui';
import {
  Chart,
  RankedList,
  JourneyChart,
  RetentionChart,
  ScatterChart,
  FunnelFlow,
  Heatmap,
  Visualization,
  type ChartSeries,
} from '@altertable/data-app-visualization';
import {
  parseVisualization,
  parseVisualizationSpec,
  type VisualizationSpec,
} from '@altertable/data-app-visualization/spec';

import { compileOnly } from '@/tests/public-api/fixtures/compile-only';

// Compile public declarations as an app would: existing item props and composable row props.
const items = [{ id: 'jan', label: 'Jan', value: 12 }] as const;
const existing: LineChartProps = {
  items,
  unit: 'ms',
  ariaLabel: 'Latency',
  formatValue: value => value.toFixed(1),
};
type Row = {
  month: string;
  timestamp: number;
  observedAt: Date;
  revenue: number;
  target: number | null;
};
const rows: readonly Row[] = [
  {
    month: 'Jan',
    timestamp: 0,
    observedAt: new Date(0),
    revenue: 12,
    target: null,
  },
];
const composed: ComposedChartProps<Row> = {
  data: rows,
  ariaLabel: 'Monthly revenue and target',
  className: 'app-revenue',
};
// @ts-expect-error Accessible chart names are required, as for standalone charts.
const missingName: ComposedChartProps<Row> = { data: rows };

const charts = (
  <>
    <BarChart {...existing} />
    <LineChart {...existing} />
    <AreaChart {...existing} />
    <PieChart
      ariaLabel="Revenue share"
      unit="dollars"
      rows={rows}
      id="month"
      label="month"
      value="revenue"
      showLegend={false}
    />
    <ComposedChart {...composed}>
      <ComposedChart.XAxis<Row> dataKey="month" />
      <ComposedChart.XAxis<Row, string>
        dataKey={row => row.month}
        xAxisId="authored"
        type="category"
        tickFormatter={value => `Month: ${value}`}
      />
      <ComposedChart.XAxis<Row, Date>
        dataKey={row => row.observedAt}
        xAxisId="callback-time"
        scale="utc"
        ticks={[0]}
        tickFormatter={value => String(value)}
      />
      <ComposedChart.XAxis<Row>
        dataKey="timestamp"
        type="number"
        xAxisId="time"
        hide
      />
      <ComposedChart.XAxis<Row> dataKey="observedAt" xAxisId="observed" hide />
      <ComposedChart.YAxis yAxisId="revenue" />
      <ComposedChart.Bar<Row> dataKey="revenue" yAxisId="revenue" />
      <ComposedChart.Bar<Row> dataKey="target" yAxisId="revenue" />
      <ComposedChart.Line<Row>
        dataKey="target"
        dot={true}
        activeDot={false}
        connectNulls={false}
        yAxisId="revenue"
      />
      <ComposedChart.Area<Row>
        dataKey="revenue"
        dot={false}
        yAxisId="revenue"
      />
      <ComposedChart.Tooltip />
      <ComposedChart.Legend maxVisibleItems={6} />
    </ComposedChart>
    <ChartLegend>
      <ChartLegend.Item>
        <ChartLegend.Marker kind="line" />
        <ChartLegend.Label>Target</ChartLegend.Label>
      </ChartLegend.Item>
    </ChartLegend>
  </>
);
compileOnly(
  charts,
  <VisualizationProvider mode="static">{charts}</VisualizationProvider>
);
compileOnly(missingName);

// @ts-expect-error Marker geometry must be deliberate when composing a legend.
const unspecifiedMarker = <ChartLegend.Marker color="var(--atbl-chart-1)" />;
compileOnly(unspecifiedMarker);

const capture: VisualizationProviderProps = {
  children: charts,
  onReady: () => window.print(),
};
compileOnly(capture);

const unexpectedTitle: ComposedChartProps<Row> = {
  ...composed,
  // @ts-expect-error Plot descriptions belong to the containing widget.
  title: 'Revenue',
};
compileOnly(unexpectedTitle);

const incompatibleAxisAccessor: Parameters<
  typeof ComposedChart.XAxis<Row, string>
>[0] = {
  // @ts-expect-error Authored accessors retain their declared value type.
  dataKey: row => row.observedAt,
};
compileOnly(incompatibleAxisAccessor);

// Every menu entry acts: it runs, links, or both.
const runs: MenuAction = { id: 'filter', label: 'Filter', onSelect: () => {} };
const links: MenuAction = { id: 'open', label: 'Open', href: '/pages' };
// @ts-expect-error A menu entry that neither runs nor links does nothing.
const inert: MenuAction = { id: 'goal', label: 'Set as goal' };
// @ts-expect-error newTab only applies to a link.
const newTabWithoutLink: MenuAction = {
  id: 'x',
  label: 'X',
  onSelect: () => {},
  newTab: true,
};
compileOnly(runs, links, inert, newTabWithoutLink);

// A beeswarm places rows by a date or a number, and reads both kinds of dot.
const swarms = (
  <>
    <BeeswarmChart
      ariaLabel="Observations"
      rows={rows}
      label="month"
      x="observedAt"
      xLabel="Observed"
      unit="observations"
      tooltip={reading =>
        reading.kind === 'row' ? reading.row.month : reading.rows.length
      }
    />
    <BeeswarmChart
      ariaLabel="Revenue"
      rows={rows}
      label="month"
      x="revenue"
      xLabel="Revenue"
      xUnit="dollars"
      height={width => width / 2}
      xFormat={amount => amount.toFixed(2)}
      unit={{ one: 'month', other: 'months' }}
    />
    <BeeswarmChart
      ariaLabel="Months"
      rows={rows}
      label="month"
      // @ts-expect-error Dots sit at a date or a number, not at text.
      x="month"
      xLabel="Month"
      unit="months"
    />
  </>
);
compileOnly(swarms);

type CountryRow = { code: string | null; name: string; visitors: number };
const countryRows: readonly CountryRow[] = [];

// A map places rows by country code, and its tooltips tell a country from a crowd.
const maps = (
  <>
    <WorldMap
      ariaLabel="Visitors by country"
      rows={countryRows}
      country="code"
      value="visitors"
      unit="visitors"
      projection="globe"
      selected={row => row.code === 'FR'}
      tooltip={reading =>
        reading.kind === 'row' ? reading.row.name : reading.countries.length
      }
      overlay={<WorldMapZoomControls />}
    />
    <WorldMap
      ariaLabel="Visitors by country"
      rows={countryRows}
      country={row => row.code}
      label="name"
      value="visitors"
      unit="visitors"
      valueFormat={value => `${value} people`}
      selected={['FR'] as const}
      inView={null}
      daylightAt={new Date()}
      height="fill"
    />
    <WorldMap
      ariaLabel="Visitors by country"
      rows={countryRows}
      // @ts-expect-error A country is named by its code, not by an amount.
      country="visitors"
      value="visitors"
      unit="visitors"
    />
  </>
);
compileOnly(maps);
const spec = {
  type: 'chart',
  x: 'label',
  series: [{ id: 'sales', label: 'Sales', value: 'value' }],
} as const satisfies VisualizationSpec<(typeof items)[number]>;
const ranking = {
  type: 'ranked-list',
  id: 'month',
  label: 'month',
  value: 'revenue',
  previous: 'target',
} satisfies VisualizationSpec<Row>;
const worldMap = {
  type: 'world-map',
  country: 'code',
  value: 'visitors',
  unit: 'visitors',
  daylightAt: '2026-06-21T12:00:00Z',
} satisfies VisualizationSpec<{ code: string; visitors: number }>;
const journey = {
  type: 'journey',
  path: 'events',
  count: 'users',
  unit: 'users',
} satisfies VisualizationSpec<{ events: readonly string[]; users: number }>;
const description: VisualizationSpec = parseVisualizationSpec(spec);
const checked = parseVisualization({ spec: description, rows: items });
const wrong = {
  ...spec,
  // @ts-expect-error A measure cannot use a text column.
  series: [{ id: 'sales', label: 'Sales', value: 'label' }],
} satisfies VisualizationSpec<(typeof items)[number]>;
compileOnly(
  wrong,
  journey,
  worldMap,
  <Visualization spec={ranking} rows={rows} ariaLabel="Revenue" />,
  <Visualization {...checked} ariaLabel="Sales" />,
  <Visualization
    // @ts-expect-error The selected measure is missing.
    spec={spec}
    rows={[{ label: 'Jan', price: 2 }]}
    ariaLabel="Sales"
  />,
  // @ts-expect-error The rows come from the query.
  <Visualization spec={spec} ariaLabel="Sales" />
);
const base = { id: 'sales', label: 'Sales', value: 'value' } as const;
type ItemSeries = ChartSeries<(typeof items)[number]>;
const composedSeries = [
  { ...base, previous: row => row.value, valueFormat: n => n.toFixed(1) },
  { ...base, mark: 'area', stack: 'total', hatched: true },
] as const satisfies readonly [ItemSeries, ItemSeries];
compileOnly(
  <Visualization spec={spec} rows={items} ariaLabel="Sales" />,
  // @ts-expect-error The host supplies the accessible name.
  <Visualization spec={spec} rows={items} />,
  <RankedList
    ariaLabel="Sales"
    rows={items}
    id="id"
    label={row => <b>{row.label}</b>}
    detail={row => row.value}
    value="value"
    menu={row => [[{ id: row.id, label: row.label, href: '/' }]]}
  />,
  <Chart
    ariaLabel="Sales"
    rows={items}
    x={row => new Date(row.value)}
    series={composedSeries}
    tooltip={reading => <b>{reading.row.label}</b>}
  />,
  <Chart
    ariaLabel="Sales"
    rows={[[1, 2]] as const}
    x={row => row[0]}
    series={[{ ...base, value: row => row[1] }]}
  />,
  // @ts-expect-error The existing chart still requires an accessible name.
  <Chart rows={items} x="label" series={composedSeries} />,
  // @ts-expect-error The existing list still requires an accessible name.
  <RankedList rows={items} id="id" label="label" value="value" />,
  <RankedList
    ariaLabel="Sales"
    rows={items}
    id="id"
    label="label"
    // @ts-expect-error The label column is not numeric.
    value="label"
  />,
  // @ts-expect-error A chart needs at least one series.
  <Chart ariaLabel="Sales" rows={items} x="label" series={[]} />,
  <Chart
    ariaLabel="Sales"
    rows={items}
    x="label"
    // @ts-expect-error A series cannot read a string column as a measure.
    series={[{ ...base, value: 'label' }]}
  />,
  <Chart
    ariaLabel="Sales"
    rows={[[1, 2]] as const}
    // @ts-expect-error A tuple is read by callback, not by property name.
    x="0"
    series={[{ ...base, value: row => row[1] }]}
  />
);
const comparison: ItemSeries = {
  ...base,
  mark: 'bar',
  stack: 'total',
  // @ts-expect-error A stacked series cannot compare periods.
  previous: 'value',
};
// @ts-expect-error Lines cannot be stacked.
const stackedLine: ItemSeries = { ...base, stack: 'total' };
compileOnly(comparison, stackedLine);

const byPlan = {
  type: 'chart',
  x: 'month',
  xFormat: { kind: 'count' },
  orientation: 'horizontal',
  series: { group: 'month', value: 'revenue', mark: 'bar', stack: 'all' },
} as const satisfies VisualizationSpec<Row>;
const accounts = {
  type: 'table',
  id: 'month',
  columns: [
    { id: 'month', label: 'Month', value: 'month' },
    { id: 'revenue', label: 'Revenue', type: 'number', value: 'revenue' },
  ],
} as const satisfies VisualizationSpec<Row>;
compileOnly(
  <Visualization spec={byPlan} rows={rows} ariaLabel="Revenue" />,
  <Visualization spec={accounts} rows={rows} ariaLabel="Revenue" />,
  <Chart
    ariaLabel="Revenue"
    rows={rows}
    x="observedAt"
    xFormat={value => String(value)}
    series={{ group: row => row.month, value: 'target' }}
    itemActions={(row, group) => [
      { id: 'open', label: `${row.month} ${group.length}`, href: '/' },
    ]}
  />,
  <Chart
    ariaLabel="Revenue"
    rows={rows}
    x="month"
    // @ts-expect-error A group names its own series.
    series={{ group: 'month', value: 'revenue', id: 'plan' }}
  />,
  <Chart
    ariaLabel="Revenue"
    rows={rows}
    x="month"
    // @ts-expect-error A group is text, not a number.
    series={{ group: 'revenue', value: 'revenue' }}
  />
);
const wrongColumn = {
  ...accounts,
  columns: [
    // @ts-expect-error A number column cannot read text.
    { id: 'month', label: 'Month', type: 'number', value: 'month' },
  ],
} satisfies VisualizationSpec<Row>;
compileOnly(wrongColumn);

const paths = [{ events: ['Visit', 'Buy'], users: 10, end: null }] as const;
compileOnly(
  <JourneyChart
    ariaLabel="Paths"
    rows={paths}
    path="events"
    count="users"
    outcome="end"
    unit="users"
  />,
  <JourneyChart
    ariaLabel="Paths"
    rows={paths}
    // @ts-expect-error Paths need a sequence of event names.
    path="users"
    count="users"
    unit="users"
  />,
  <RetentionChart
    ariaLabel="Active"
    rows={rows}
    group="month"
    cohortSize="revenue"
    offset="timestamp"
    rate="target"
    retained="target"
    unit="users"
  />,
  <ScatterChart
    ariaLabel="Sales"
    rows={items}
    id="id"
    label="label"
    x="value"
    y={row => row.value}
    xLabel="X"
    yLabel="Y"
    xUnit="users"
    yUnit="users"
    xFormat={n => n.toFixed(1)}
  />,
  <FunnelFlow
    ariaLabel="Sales"
    rows={items}
    id="id"
    label={row => <b>{row.label}</b>}
    value="value"
  />,
  <Heatmap
    ariaLabel="Sales"
    rows={items}
    x="id"
    y="label"
    value="value"
    valueLabel="Sales"
    xFormat={key => key.toUpperCase()}
  />
);
