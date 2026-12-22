import { Ranking } from '@altertable/data-app-react';
import {
  ActionMenu,
  BarChart,
  Chart,
  ChartLegend,
  JourneyChart,
  ComposedChart,
  ChartTooltipContent,
  FunnelFlow,
  injectDataAppStyles,
  PieChart,
  RankedList,
  ScatterChart,
  ScatterTooltipContent,
  useChartLink,
  type ChartRange,
  VisualizationProvider,
} from '@altertable/data-app-react/ui';
import { Visualization } from '@altertable/data-app-visualization';
import { parseVisualization } from '@altertable/data-app-visualization/spec';
import { parseVegaLite } from '@altertable/data-app-visualization/vega-lite';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';

import { StaticCharts } from '@/tests/public-api/fixtures/static-charts';
import { vegaLiteSpecs } from '@/tests/public-api/fixtures/vega-lite-specs';
import { specs } from '@/tests/public-api/fixtures/visualization-specs';

injectDataAppStyles();
const day = 86_400_000;
const days = [2.4, 2.8, 3.34, 3.1, 0.87].map((seconds, index) => ({
  day: new Date(Date.UTC(2026, 11, 1) + index * day),
  seconds,
  previous: index === 4 ? 2.9 : 2.5,
  errors: index + 1,
}));
const pages = [
  { path: '/', visitors: 1200, previous: 1000 },
  { path: '/pricing', visitors: 300, previous: 400 },
  { path: '/docs', visitors: 100, previous: null },
];
const route = [
  { page: '/', visits: 1000 },
  { page: '/pricing', visits: 400 },
  { page: '/signup', visits: 100 },
];
const countries = [
  { country: 'France', revenue: 120 },
  { country: 'Japan', revenue: 80 },
  { country: 'France', revenue: 999 },
];

const visits = Array.from({ length: 90 }, (_, index) => ({
  day: new Date(Date.UTC(2026, 9, 1) + index * day).toISOString().slice(0, 10),
  visits: 1000 + ((index * 37) % 400),
}));
const plans = [
  { plan: 'Enterprise annual with premium support', revenue: 182_000 },
  { plan: 'Business monthly self-serve', revenue: 96_500 },
  { plan: 'Starter monthly self-serve', revenue: 41_200 },
  { plan: 'Education and nonprofit discount', revenue: 12_800 },
];

function seconds(value: number) {
  return `${value.toFixed(2)}s`;
}

/** Field names, and the legend and zoom kept by the app. */
function ControlledChart() {
  const [hidden, setHidden] = useState<string[]>(['errors']);
  const [zoom, setZoom] = useState<ChartRange | null>({
    start: new Date('2026-10-10'),
    end: new Date('2026-10-20'),
  });
  return (
    <>
      <Chart
        ariaLabel="Controlled visits"
        rows={visits.map(row => ({ ...row, errors: row.visits / 50 }))}
        x="day"
        series={[
          { id: 'visits', label: 'Visits', value: 'visits' },
          { id: 'errors', label: 'Errors', value: 'errors' },
        ]}
        hiddenSeries={hidden}
        onHiddenSeriesChange={setHidden}
        zoom={zoom}
        onZoomChange={setZoom}
      />
      <output aria-label="Controlled state">
        {`${hidden.join(',') || 'none'} ${zoom ? zoom.start.toISOString().slice(0, 10) : 'all'}`}
      </output>
    </>
  );
}

function Example() {
  const link = useChartLink();
  const [opened, setOpened] = useState('none');
  const [arrived, setArrived] = useState(false);
  return (
    <>
      <Chart
        ariaLabel="Toolbar slot"
        rows={days}
        x="day"
        toolbar={state => (
          <output aria-label="Zoomed">{String(!!state.zoom)}</output>
        )}
        series={[{ id: 'load', label: 'Load', value: 'seconds' }]}
      />
      <ScatterChart
        ariaLabel="Tooltip slot"
        xLabel="Requests"
        yLabel="Cost"
        xUnit="requests"
        yUnit="USD"
        rows={[{ id: 'w1', label: 'Workspace 1', x: 1000, y: 20 }]}
        id="id"
        label="label"
        x="x"
        y="y"
        tooltip={reading => (
          <>
            <ScatterTooltipContent reading={reading} />
            <span>{(reading.y / reading.x) * 1000} USD per 1,000</span>
          </>
        )}
      />
      <PieChart
        ariaLabel="Plans without a legend"
        unit="accounts"
        showLegend={false}
        rows={[
          { id: 'free', label: 'Free', value: 60 },
          { id: 'pro', label: 'Pro', value: 30 },
        ]}
        id="id"
        label="label"
        value="value"
        itemActions={item => [
          {
            id: 'filter',
            label: 'Filter by plan',
            onSelect: () => setOpened(`plan ${item.id}`),
          },
        ]}
      />
      <ScatterChart
        ariaLabel="Workspaces by cost"
        xLabel="Requests"
        yLabel="Cost"
        xUnit="requests"
        yUnit="USD"
        rows={[
          { id: 'b', label: 'Workspace B', x: 300, y: 1_250_000 },
          { id: 'a', label: 'Workspace A', x: 100, y: 400_000 },
        ]}
        id="id"
        label="label"
        x="x"
        y="y"
        yFormat={value => value.toLocaleString('en-US')}
        itemActions={item => [
          {
            id: 'open',
            label: 'Open workspace',
            onSelect: () => setOpened(`workspace ${item.id}`),
          },
          { id: 'compare', label: 'Compare', onSelect() {} },
        ]}
      />
      <Chart
        ariaLabel="Load time"
        link={link}
        rows={days}
        x={row => row.day}
        valueFormat={seconds}
        series={[
          {
            id: 'load',
            label: 'Load time',
            mark: 'area',
            value: row => row.seconds,
            previous: row => row.previous,
            callouts: ['max', 'last'],
          },
          {
            id: 'errors',
            label: 'Errors',
            mark: 'bar',
            axis: 'end',
            value: row => row.errors,
            valueFormat: { kind: 'count' },
          },
        ]}
      />
      <Chart
        ariaLabel="Errors"
        link={link}
        rows={days}
        x={row => row.day}
        series={[{ id: 'errors', label: 'Errors', value: row => row.errors }]}
      />
      <Chart
        ariaLabel="Revenue by country"
        rows={countries}
        x={row => row.country}
        itemActions={row => [
          {
            id: 'open',
            label: `Open ${row.country}`,
            onSelect: () => setOpened(row.country),
          },
        ]}
        series={[
          {
            id: 'revenue',
            label: 'Revenue',
            mark: 'bar',
            value: row => row.revenue,
          },
        ]}
      />
      {/* A host draws menus its own way, here by extending the package's menu. */}
      <VisualizationProvider
        renderMenu={request => (
          <ActionMenu
            {...request}
            sections={[
              ...request.sections,
              [
                {
                  id: 'host',
                  label: 'Added by the host',
                  onSelect: () => setOpened('host'),
                },
              ],
            ]}
          />
        )}
      >
        <Chart
          ariaLabel="Countries with host menus"
          rows={countries.slice(0, 2)}
          x={row => row.country}
          menu={row => [
            [
              {
                id: 'filter',
                label: `Filter by ${row.country}`,
                primary: true,
                onSelect: () => setOpened(`filter ${row.country}`),
              },
              {
                id: 'pin',
                kind: 'submenu',
                label: 'Pin to',
                sections: [
                  [
                    {
                      id: 'home',
                      label: 'Home',
                      onSelect: () => setOpened(`pin ${row.country}`),
                    },
                  ],
                ],
              },
            ],
          ]}
          tooltip={reading => (
            <>
              <ChartTooltipContent reading={reading} />
              <span>
                Share {reading.values[0]?.value === 120 ? '60%' : '40%'}
              </span>
            </>
          )}
          series={[
            {
              id: 'revenue',
              label: 'Revenue',
              mark: 'bar',
              value: row => row.revenue,
            },
          ]}
        />
      </VisualizationProvider>
      <Chart
        ariaLabel="Daily visits"
        rows={visits}
        x={row => row.day}
        valueFormat={{ kind: 'count' }}
        series={[{ id: 'visits', label: 'Visits', value: row => row.visits }]}
      />
      <Chart
        ariaLabel="Revenue by plan"
        rows={plans}
        x={row => row.plan}
        valueFormat={{ kind: 'currency', currency: 'USD' }}
        series={[
          {
            id: 'revenue',
            label: 'Revenue',
            mark: 'bar',
            color: '#8040c0',
            value: row => row.revenue,
          },
        ]}
      />
      <button
        type="button"
        style={{ minHeight: 24 }}
        onClick={() => setArrived(true)}
      >
        Load visits
      </button>
      <Chart
        ariaLabel="Arriving visits"
        rows={arrived ? visits : []}
        x={row => row.day}
        series={[{ id: 'visits', label: 'Visits', value: row => row.visits }]}
      />
      <BarChart
        ariaLabel="Legacy conversion"
        unit="conversion"
        valueFormat={{ kind: 'ratio' }}
        showYAxis
        items={[
          { id: 'a', label: 'Search', value: 0.42 },
          { id: 'b', label: 'Email', value: 0 },
          { id: 'c', label: 'Ads', value: 0.18 },
        ]}
      />
      <ControlledChart />
      <RankedList
        ariaLabel="Top pages"
        rows={pages}
        id={row => row.path}
        label={row => row.path}
        value={row => row.visitors}
        previous={row => row.previous}
        headings={{ label: 'Page', value: 'Visitors' }}
        valueFormat={{ kind: 'count' }}
        limit={2}
        selected={row => opened === `filter ${row.path}`}
        itemActions={row => [
          {
            id: 'filter',
            label: 'Filter by page',
            primary: true,
            onSelect: () => setOpened(`filter ${row.path}`),
          },
          {
            id: 'goal',
            label: 'Set as funnel goal',
            onSelect: () => setOpened(`goal ${row.path}`),
          },
        ]}
      />
      <Chart
        ariaLabel="Loading visits"
        loading
        rows={[]}
        x={(row: { day: string }) => row.day}
        series={[
          { id: 'visits', label: 'Visits', mark: 'bar', value: () => 0 },
        ]}
      />
      <RankedList
        ariaLabel="Empty referrers"
        rows={[] as { host: string }[]}
        id={row => row.host}
        label={row => row.host}
        value={() => 0}
        empty={
          <>
            <p>No referrers yet</p>
            <p>Visits from other sites show up here.</p>
          </>
        }
      />
      <RankedList
        ariaLabel="Exits"
        rows={[
          { page: '/pricing', visits: 40 },
          { page: null, visits: 20 },
        ]}
        id={row => row.page ?? 'left'}
        label={row => row.page ?? 'Left the site'}
        value={row => row.visits}
        menu={row =>
          row.page === null
            ? [[]]
            : [[{ id: 'open', label: 'Open page', href: '#exit-pricing' }]]
        }
      />
      <RankedList
        ariaLabel="Archived pages"
        rows={[{ page: '/legacy', visits: 5 }]}
        id="page"
        label="page"
        value="visits"
        menu={row => [
          [
            {
              id: 'restore',
              label: 'Restore page',
              disabled: true,
              onSelect: () => setOpened(`restore ${row.page}`),
            },
          ],
        ]}
      />
      <FunnelFlow
        ariaLabel="Funnel steps"
        rows={route}
        id={step => step.page}
        label={step => step.page}
        value={step => step.visits}
        unit={{ one: 'visit', other: 'visits' }}
        still
        itemActions={step => [
          {
            id: 'filter',
            label: 'Filter by page',
            onSelect: () => setOpened(`filter ${step.page}`),
          },
        ]}
        exits={(step, index) => index === 0 && <p>Exits of {step.page}</p>}
      />
      <Chart
        ariaLabel="Revenue versus last year"
        rows={[
          { country: 'France', revenue: 120, previous: 100 },
          { country: 'Japan', revenue: 80, previous: 110 },
        ]}
        x={row => row.country}
        series={[
          {
            id: 'revenue',
            label: 'Revenue',
            mark: 'bar',
            value: row => row.revenue,
            previous: row => row.previous,
          },
        ]}
      />
      <output aria-label="Opened">{opened}</output>
      <UndrawnParts />
    </>
  );
}

const examples = new Map([
  ['?provider', ProviderExample],
  ['?capture', CaptureExample],
  ['?nested', NestedExample],
  ['?static', StaticExample],
  ['?all', StaticCharts],
  ['?wide', StaticCharts],
  ['?specs', SpecExample],
  ['?rows', RowsExample],
  ['?stacked', StackedAreas],
  ['?vega-lite', VegaLiteExample],
  ['?vega-lite-static', StaticVegaLiteExample],
]);
const Charts = examples.get(location.search) ?? Example;
createRoot(document.getElementById('root')!).render(<Charts />);

function ProviderExample() {
  const [mode, setMode] = useState<'interactive' | 'static'>('interactive');
  const [signals, setSignals] = useState(0);
  const [rows, setRows] = useState(pages);
  const [width, setWidth] = useState(720);
  return (
    <main style={{ width }}>
      <button onClick={() => setMode('static')}>Use static mode</button>
      <button onClick={() => setRows(pages.slice(1))}>Remove first page</button>
      <button onClick={() => setWidth(900)}>Widen container</button>
      <output aria-label="Signals">{signals}</output>
      <VisualizationProvider
        mode={mode}
        onReady={() => setSignals(Math.min(signals + 1, 5))}
      >
        <input aria-label="Caption" defaultValue="Visits" />
        <RankedList
          ariaLabel="Pages"
          rows={rows}
          id="path"
          label="path"
          value="visitors"
          limit={1}
        />
      </VisualizationProvider>
    </main>
  );
}

function CaptureExample() {
  const [updated, setUpdated] = useState(false);
  const rows = updated ? route.map(row => ({ ...row, visits: 1000 })) : route;
  return (
    <div style={{ width: updated ? 900 : 720 }}>
      <button onClick={() => setUpdated(true)}>Update visits</button>
      <VisualizationProvider
        mode="static"
        onReady={() => window.dispatchEvent(new Event('capture'))}
      >
        <Chart
          ariaLabel="Visits"
          rows={rows}
          x="page"
          series={[
            { id: 'visits', label: 'Visits', value: 'visits', mark: 'line' },
          ]}
        />
        <div style={{ marginTop: '110vh' }}>
          <FunnelFlow
            ariaLabel="Steps"
            rows={rows}
            id="page"
            label="page"
            value="visits"
            unit={{ one: 'visit', other: 'visits' }}
          />
        </div>
      </VisualizationProvider>
    </div>
  );
}

function NestedExample() {
  const [width, setWidth] = useState(720);
  return (
    <main style={{ width }} hidden>
      <button onClick={() => setWidth(900)}>Widen container</button>
      <VisualizationProvider
        mode="static"
        onReady={() => window.dispatchEvent(new Event('outer'))}
      >
        <VisualizationProvider
          onReady={() => window.dispatchEvent(new Event('inner'))}
        >
          <Visualization
            ariaLabel="Visits"
            {...parseVisualization({
              rows: route,
              spec: {
                type: 'chart',
                x: 'page',
                series: [
                  {
                    id: 'visits',
                    label: 'Visits',
                    value: 'visits',
                    mark: 'line',
                  },
                  { id: 'total', label: 'Total', value: 'visits', mark: 'bar' },
                ],
              },
            })}
          />
          <Visualization
            ariaLabel="Pages"
            {...parseVisualization({
              rows: pages,
              spec: {
                type: 'ranked-list',
                id: 'path',
                label: 'path',
                value: 'visitors',
                limit: 1,
              },
            })}
          />
        </VisualizationProvider>
      </VisualizationProvider>
    </main>
  );
}

function StaticExample() {
  const rows = Array.from({ length: 12 }, (_, index) => ({
    name: 'Channel ' + index,
    count: 100 - index * 5,
    path: ['Visit', 'Channel ' + index, 'Signup', 'Trial', 'Order', 'Renewal'],
  }));
  const counts = { rows, id: 'name', label: 'name', value: 'count' } as const;
  return (
    <main style={{ padding: 32 }} hidden>
      <VisualizationProvider mode="static">
        <JourneyChart
          ariaLabel="Paths"
          rows={rows}
          path="path"
          count="count"
          unit="users"
        />
        <ChartLegend layout="vertical" aria-label="Channels">
          {rows.map(row => (
            <ChartLegend.Item key={row.name}>{row.name}</ChartLegend.Item>
          ))}
        </ChartLegend>
        <RankedList ariaLabel="Ranking" {...counts} limit={2} />
        <FunnelFlow ariaLabel="Funnel" {...counts} rows={rows.slice(0, 6)} />
      </VisualizationProvider>
    </main>
  );
}

/** Parts from the Recharts era that Chart cannot draw: the series still draw, and
 * the chart reports what it left out. */
function UndrawnParts() {
  const [warnings, setWarnings] = useState<string[]>([]);
  return (
    <VisualizationProvider
      reportWarning={{
        warn: (_kind, _name, message) =>
          setWarnings(current => [...new Set([...current, message])]),
        clear: () => {},
      }}
    >
      <ComposedChart
        ariaLabel="Legacy parts"
        data={[
          { month: 'Jan', orders: 12, returns: 2 },
          { month: 'Feb', orders: 18, returns: 3 },
        ]}
      >
        <ComposedChart.XAxis dataKey="month" />
        <ComposedChart.YAxis domain={[0, 100]} />
        <ComposedChart.Tooltip content={() => null} />
        <ComposedChart.Bar dataKey="orders" name="Orders">
          <ComposedChart.Cell fill="red" />
        </ComposedChart.Bar>
        <ComposedChart.Scatter dataKey="returns" />
        <ComposedChart.ReferenceArea y1={10} y2={15} />
        <ComposedChart.ReferenceLine y={15} label={{ value: 'Target' }} />
        <ComposedChart.Brush />
        <Returns />
      </ComposedChart>
      <ComposedChart
        ariaLabel="Vertical layout"
        layout="vertical"
        data={[
          { team: 'Sales', score: 4 },
          { team: 'Support', score: -2 },
        ]}
      >
        <ComposedChart.XAxis type="number" />
        <ComposedChart.YAxis type="category" dataKey="team" />
        <ComposedChart.Bar dataKey="score" />
        <ComposedChart.ReferenceLine x={0} label="Neutral" />
      </ComposedChart>
      <div style={{ width: 200 }}>
        <Chart
          ariaLabel="Narrow target"
          rows={[
            { day: '2026-12-01', visits: 4 },
            { day: '2026-12-02', visits: 6 },
          ]}
          x="day"
          series={[{ id: 'visits', label: 'Visits', value: 'visits' }]}
          references={[
            { value: 5, label: 'Quarterly target agreed with the team' },
          ]}
        />
      </div>
      <Ranking
        aria-label="Legacy ranking"
        id="legacy-ranking"
        items={[{ id: 'a', label: 'Alpha', value: 3 }]}
        formatValue={value => <b>{value}</b>}
      />
      <output aria-label="Legacy warnings">{warnings.join('\n')}</output>
    </VisualizationProvider>
  );
}

/** An app's own component around a part: ComposedChart cannot read inside it. */
function Returns() {
  return <ComposedChart.Line dataKey="returns" />;
}
// The bundler may rename the function; the warning reads this name.
Returns.displayName = 'Returns';

type StackRow = { x: number; low: number; middle: number | null; top: number };

const stacks: Record<string, StackRow[]> = {
  'Sharp changes': [25, 25, 0, 25, 3, 60, 58, 4].map((low, x) => ({
    x,
    low,
    middle: 40 - ((x * 17) % 31),
    top: 10 + ((x * 23) % 37),
  })),
  // The middle series skips two samples, so the top one rests on the lowest.
  'Middle gap': [25, 25, 0, 40, 3, 60, 8, 30].map((low, x) => ({
    x,
    low,
    middle: x === 3 || x === 4 ? null : 20,
    top: 15,
  })),
  // More samples than pixels, so each curve keeps its own.
  Dense: Array.from({ length: 5000 }, (_, x) => ({
    x,
    low: 40 + 30 * Math.sin(x / 200) + ((x * 37) % 11),
    middle: 30 + ((x * 53) % 17),
    top: 20 + ((x * 29) % 13),
  })),
  // Samples that turn negative stack downward instead.
  'Mixed signs': [20, 24, -12, -20, 18, 30, 6, 22].map((low, x) => ({
    x,
    low,
    middle: 15,
    top: 10,
  })),
  // The middle area hangs below zero, so the top one rests on the lowest.
  'Negative middle': [20, 60, 12, 45, 18, 70, 6, 22].map((low, x) => ({
    x,
    low,
    middle: -15 - ((x * 7) % 20),
    top: 10,
  })),
};

function StackedAreas() {
  return (
    <VisualizationProvider mode="static">
      {Object.entries(stacks).map(([name, rows]) => (
        <Chart
          key={name}
          ariaLabel={name}
          rows={rows}
          x={row => row.x}
          series={[
            {
              id: 'low',
              label: 'Low',
              mark: 'area',
              stack: 'all',
              value: row => row.low,
            },
            {
              id: 'middle',
              label: 'Middle',
              mark: 'area',
              stack: 'all',
              value: row => row.middle,
            },
            {
              id: 'top',
              label: 'Top',
              mark: 'area',
              stack: 'all',
              value: row => row.top,
            },
          ]}
        />
      ))}
    </VisualizationProvider>
  );
}

function VegaLiteExample() {
  return (
    <>
      {Object.entries(vegaLiteSpecs).map(([title, example]) => (
        <Visualization
          key={title}
          {...parseVegaLite(example)}
          ariaLabel={title}
        />
      ))}
    </>
  );
}

function StaticVegaLiteExample() {
  const [ready, setReady] = useState(false);
  return (
    <VisualizationProvider mode="static" onReady={() => setReady(true)}>
      <VegaLiteExample />
      {ready && <output>Ready</output>}
    </VisualizationProvider>
  );
}

function SpecExample() {
  return (
    <VisualizationProvider
      mode="static"
      onReady={() => window.dispatchEvent(new Event('capture'))}
    >
      {Object.entries(specs).map(([type, { rows, ...fields }]) => (
        <Visualization
          key={type}
          ariaLabel={type}
          {...parseVisualization({ spec: { type, ...fields }, rows })}
        />
      ))}
    </VisualizationProvider>
  );
}

const tickets = [
  { team: 'Support', status: 'Open', tickets: 40 },
  { team: 'Support', status: 'Closed', tickets: 160 },
  { team: 'Billing', status: 'Closed', tickets: 100 },
];
const teams = [
  { team: 'Support', opened: 200, before: 100 },
  { team: 'Billing', opened: 100, before: 120 },
  { team: 'Mobile', opened: 25, before: 50 },
];

/** Charts over the rows a query returns, without reshaping them. */
const changes = [200, -20, -50, -100].map((change, index) => ({
  page: `/guides/getting-started/with-a-very-long-section-name/and-a-page/${index}`.repeat(
    2
  ),
  day: ['Mon', 'Tue', 'Wed', 'Thu'][index]!,
  change,
}));
const hours = Array.from({ length: 24 }, (_, hour) => ({
  hour: `${String(hour).padStart(2, '0')}:00 to ${String(hour).padStart(2, '0')}:59`,
  views: 24 - hour,
}));

function RowsExample() {
  const [opened, setOpened] = useState('none');
  const [statuses, setStatuses] = useState(tickets);
  const [warnings, setWarnings] = useState<string[]>([]);
  return (
    <VisualizationProvider
      reportWarning={{
        warn: (_kind, _name, message) =>
          setWarnings(current => [...new Set([...current, message])]),
        clear: () => {},
      }}
    >
      <Chart
        ariaLabel="Tickets by team and status"
        rows={statuses}
        x="team"
        xLabel="Team"
        yLabel="Tickets"
        series={{
          group: 'status',
          groupOrder: ['Closed', 'Open'],
          value: 'tickets',
          mark: 'bar',
          stack: 'all',
        }}
        itemActions={(row, rows) => [
          {
            id: 'open',
            label: `Open ${row.team}`,
            onSelect: () =>
              setOpened(rows.map(item => item.status).join(' and ')),
          },
        ]}
      />
      <button
        onClick={() =>
          setStatuses(tickets.filter(row => row.status === 'Open'))
        }
      >
        Keep open
      </button>
      <button onClick={() => setStatuses([...tickets, ...tickets])}>
        Repeat rows
      </button>
      <Chart
        ariaLabel="Change by page"
        rows={changes}
        x="page"
        series={[
          {
            id: 'change',
            label: 'Change',
            mark: 'bar',
            color: '#8040c0',
            value: 'change',
          },
        ]}
      />
      <Chart
        ariaLabel="Change by day"
        rows={changes.slice(-3)}
        x="day"
        series={[
          {
            id: 'change',
            label: 'Change',
            mark: 'bar',
            value: 'change',
            callouts: ['min'],
          },
        ]}
      />
      <Chart
        ariaLabel="Views by hour"
        orientation="vertical"
        rows={hours}
        x="hour"
        series={[{ id: 'views', label: 'Views', mark: 'bar', value: 'views' }]}
      />
      <Chart
        ariaLabel="Tickets by team"
        orientation="horizontal"
        rows={teams}
        x="team"
        series={[
          {
            id: 'opened',
            label: 'Opened',
            mark: 'bar',
            color: '#8040c0',
            value: 'opened',
          },
        ]}
        itemActions={row =>
          row.team === 'Mobile'
            ? []
            : [
                {
                  id: 'open',
                  label: `Open ${row.team}`,
                  onSelect: () => setOpened(row.team),
                },
              ]
        }
      />
      <Chart
        ariaLabel="Tickets against last month"
        orientation="horizontal"
        rows={teams}
        x="team"
        comparisonLabel="Last month"
        series={[
          {
            id: 'opened',
            label: 'Opened',
            mark: 'bar',
            value: 'opened',
            previous: 'before',
          },
        ]}
      />
      <Chart
        ariaLabel="Requests by response time"
        rows={[1000, 2000, 3000].map(ms => ({ ms, requests: ms / 10 }))}
        x="ms"
        xLabel="Response time (ms)"
        xFormat={{ kind: 'count', compact: true }}
        yLabel={{ start: 'Requests', end: 'Share' }}
        series={[
          { id: 'requests', label: 'Requests', value: 'requests' },
          { id: 'share', label: 'Share', value: 'requests', axis: 'end' },
        ]}
      />
      <ScatterChart
        ariaLabel="Latency by region"
        rows={[
          { id: 'a', region: 'Europe', x: 1, y: 2 },
          { id: 'b', region: 'Asia', x: 2, y: 3 },
          { id: 'c', region: ' ', x: 3, y: 4 },
        ]}
        id="id"
        label="id"
        group="region"
        x="x"
        y="y"
        xLabel="Volume"
        yLabel="Latency"
        xUnit="requests"
        yUnit="ms"
      />
      <output aria-label="Opened">{opened}</output>
      <output aria-label="Warnings">{warnings.join('\n')}</output>
    </VisualizationProvider>
  );
}
