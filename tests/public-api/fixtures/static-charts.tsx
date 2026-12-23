import {
  AreaChart,
  BarChart,
  BeeswarmChart,
  Breakdown,
  Chart,
  ChartFrame,
  ComposedChart,
  FunnelChart,
  FunnelFlow,
  Heatmap,
  JourneyChart,
  LineChart,
  PieChart,
  RankedList,
  RetentionChart,
  ScatterChart,
  Table,
  VisualizationProvider,
  WorldMap,
} from '@altertable/data-app-react/ui';
import { useState, type ReactElement } from 'react';

// Every chart in the public UI takes an accessible name and a loading state.
type UI = typeof import('@altertable/data-app-react/ui');
type Examples = {
  [
    K in keyof UI as UI[K] extends (props: infer P) => ReactElement | null
      ? 'ariaLabel' | 'loading' extends keyof P
        ? K
        : never
      : never
  ]: ReactElement;
};

const rows = [
  { id: 'Visit', value: 100, cost: 25_000_000 },
  { id: 'Trial', value: 60, cost: 10_000_000 },
  { id: 'Order', value: 20, cost: 4_000_000 },
];
const items = rows.map(row => ({ ...row, label: row.id }));
const counts = {
  rows,
  id: 'id',
  label: 'id',
  value: 'value',
  unit: 'users',
} as const;

const examples: Examples = {
  AreaChart: <AreaChart ariaLabel="Area" items={items} unit="users" />,
  BarChart: <BarChart ariaLabel="Bars" items={items} unit="users" />,
  LineChart: <LineChart ariaLabel="Line" items={items} unit="users" />,
  BeeswarmChart: (
    <BeeswarmChart
      ariaLabel="Costs"
      rows={rows}
      x="cost"
      xUnit="USD"
      xLabel="Cost"
      label="id"
      unit="steps"
    />
  ),
  Breakdown: <Breakdown ariaLabel="Parts" {...counts} total={180} />,
  Chart: (
    <Chart
      ariaLabel="Counts"
      rows={rows}
      x="id"
      series={[{ id: 'users', label: 'Users', value: 'value' }]}
    />
  ),
  ChartFrame: (
    <ChartFrame
      ariaLabel="Custom"
      rows={rows}
      label="id"
      reading={row => String(row.value)}
    >
      {({ width, mark }) =>
        rows.map((row, i) => (
          <rect
            key={row.id}
            {...mark(row)}
            y={i * 40}
            width={(width * row.value) / 100}
            height={30}
          />
        ))
      }
    </ChartFrame>
  ),
  ComposedChart: (
    <ComposedChart ariaLabel="Composed" data={rows}>
      <ComposedChart.XAxis dataKey="id" />
      <ComposedChart.Bar dataKey="value" />
    </ComposedChart>
  ),
  FunnelChart: (
    <FunnelChart
      ariaLabel="Funnel"
      steps={items}
      series={[
        { id: 'users', label: 'Users', values: rows.map(row => row.value) },
      ]}
      unit="users"
    />
  ),
  FunnelFlow: <FunnelFlow ariaLabel="Flow" {...counts} />,
  Heatmap: (
    <Heatmap
      ariaLabel="Heatmap"
      rows={rows}
      x="id"
      y={() => 'Today'}
      value="value"
      valueLabel="Users"
    />
  ),
  JourneyChart: (
    <JourneyChart
      ariaLabel="Journey"
      rows={[{ path: rows.map(row => row.id), count: 20 }]}
      path="path"
      count="count"
      unit="users"
    />
  ),
  PieChart: <PieChart ariaLabel="Share" {...counts} />,
  RankedList: <RankedList ariaLabel="Ranking" {...counts} limit={1} />,
  RetentionChart: (
    <RetentionChart
      ariaLabel="Retention"
      unit="users"
      series={[
        {
          id: 'week',
          label: 'Week',
          cohortSize: 100,
          points: rows.map(({ value }, offset) => ({
            offset,
            label: 'Day ' + offset,
            rate: value / 100,
            retainedCount: value,
          })),
        },
      ]}
    />
  ),
  Table: (
    <Table
      ariaLabel="Steps"
      rows={rows}
      id="id"
      columns={[
        { id: 'step', label: 'Step', value: 'id' },
        { id: 'users', label: 'Users', type: 'number', value: 'value' },
      ]}
    />
  ),
  ScatterChart: (
    <ScatterChart
      ariaLabel="Spend"
      rows={rows}
      id="id"
      label="id"
      x="value"
      y="cost"
      xLabel="Users"
      yLabel="Cost"
      xUnit="users"
      yUnit="USD"
      yFormat={value => value.toLocaleString('en-US') + ' USD/month'}
    />
  ),
  WorldMap: (
    <WorldMap
      ariaLabel="World"
      rows={[
        { country: 'US', value: 100 },
        { country: 'FR', value: 60 },
        { country: 'BE', value: 20 },
      ]}
      country="country"
      value="value"
      unit="users"
      projection="globe"
      pulses={[{ id: 'a', country: 'US' }]}
    />
  ),
};

export function StaticCharts() {
  const [width, setWidth] = useState(location.search === '?wide' ? 896 : 320);
  return (
    <>
      <button onClick={() => setWidth(896)}>Widen</button>
      <main style={{ width }}>
        <VisualizationProvider
          mode="static"
          onReady={() => {
            document.body.dataset.ready = String(width);
          }}
        >
          {Object.entries(examples).map(([name, chart]) => (
            <section key={name} aria-label={name}>
              {chart}
            </section>
          ))}
        </VisualizationProvider>
      </main>
    </>
  );
}
