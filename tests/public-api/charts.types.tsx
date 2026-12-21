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
      // @ts-expect-error A country is named by its code, not by an amount.
      country="visitors"
      value="visitors"
      unit="visitors"
    />
  </>
);
compileOnly(maps);
