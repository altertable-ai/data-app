import {
  AreaChart,
  BarChart,
  Breakdown,
  Chart,
  ComposedChart,
  FunnelChart,
  FunnelFlow,
  JourneyChart,
  injectDataAppStyles,
  LineChart,
  PieChart,
  RankedList,
  RetentionChart,
  SearchField,
  SearchMatch,
  matchSearchText,
  Table,
  ScatterChart,
  ScatterTooltipContent,
  PieCenter,
  ChartToolbarContent,
  JourneyCardContent,
  useChartLink,
  type ChartRange,
  type ChartSeries,
} from '@altertable/data-app-react/ui';
import { Copy, ExternalLink, Filter, Globe, Goal } from 'lucide-react';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';

import {
  useLoading,
  useRows,
  WithVariants,
} from '@/dev/charts/chart-variants.tsx';
import { AgentBoxPlot } from '@/dev/charts/charts-agent-box-plot.tsx';
import { AgentBump } from '@/dev/charts/charts-agent-bump.tsx';
import { AgentCalendar } from '@/dev/charts/charts-agent-calendar.tsx';
import { AgentDumbbell } from '@/dev/charts/charts-agent-dumbbell.tsx';
import { AgentForecast } from '@/dev/charts/charts-agent-forecast.tsx';
import { AgentHistogram } from '@/dev/charts/charts-agent-histogram.tsx';
import { AgentLikert } from '@/dev/charts/charts-agent-likert.tsx';
import { AgentOnCall } from '@/dev/charts/charts-agent-on-call.tsx';
import { AgentSlope } from '@/dev/charts/charts-agent-slope.tsx';
import { AgentSmallMultiples } from '@/dev/charts/charts-agent-small-multiples.tsx';
import { AgentTimeline } from '@/dev/charts/charts-agent-timeline.tsx';
import { AgentWaterfall } from '@/dev/charts/charts-agent.tsx';
import {
  BeeswarmExample,
  GroupedBeeswarmExample,
} from '@/dev/charts/charts-beeswarm.tsx';
import {
  BulletExample,
  CustomMenuComponentExample,
  CustomMenuExample,
  CustomTooltipComponentExample,
  CustomTooltipExample,
  DivergingHeatmapExample,
  HeatmapExample,
} from '@/dev/charts/charts-custom.tsx';
import {
  GroupedRowsExample,
  GroupedScatterExample,
  HorizontalChangeExample,
  HorizontalComparisonExample,
  SpecExamples,
} from '@/dev/charts/charts-rows.tsx';
import { TrafficExample } from '@/dev/charts/charts-world-map-traffic.tsx';
import {
  GlobeExample,
  WorldMapExample,
} from '@/dev/charts/charts-world-map.tsx';
import {
  Example,
  ExampleSlot,
  Examples,
  ExampleSection,
} from '@/dev/charts/examples.tsx';

// Every chart variant on one page. The controls above the charts switch theme,
// radius, palette, data, and width, and keep the combination in the URL.
injectDataAppStyles();

const day = 86_400_000;
const hour = 3_600_000;
const today = Date.UTC(2026, 11, 17);

/** Deterministic noise, so every load renders the same data. */
function random(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

const noise = random(3);
const loadTimes = Array.from({ length: 37 }, (_, index) => {
  const drift = 2.4 + index * 0.03 + Math.sin(index / 3) * 0.15;
  const fixed = index > 32 ? 0.9 + noise() * 0.06 : drift + noise() * 0.2;
  return {
    day: new Date(Date.UTC(2025, 10, 9) + index * day),
    seconds: index === 33 ? 0.95 : index === 32 ? 2.3 : fixed,
  };
});

const revenueNoise = random(7);
const revenue = Array.from({ length: 30 }, (_, index) => {
  const weekly = [0.7, 1, 1.05, 1.1, 1.08, 1.2, 0.8][index % 7] ?? 1;
  return {
    day: new Date(Date.UTC(2026, 10, 17) + index * day),
    revenue: Math.round(
      42_000 * weekly * (1 + index / 90) + revenueNoise() * 4000
    ),
    previousRevenue: Math.round(38_000 * weekly + revenueNoise() * 4000),
    orders: Math.round(300 * weekly + revenueNoise() * 40),
  };
});

const trafficNoise = random(11);
const traffic = Array.from({ length: 24 * 7 }, (_, index) => {
  const daily = Math.max(
    0.15,
    Math.sin((((index % 24) - 6) / 24) * Math.PI * 2) + 0.9
  );
  const incident = index > 110 && index < 116;
  return {
    hour: new Date(Date.UTC(2026, 11, 10) + index * hour),
    ok: Math.round(1200 * daily + trafficNoise() * 120),
    clientErrors: Math.round(40 * daily + trafficNoise() * 10),
    serverErrors: Math.round((incident ? 160 : 6) * daily + trafficNoise() * 6),
    p50: 120 + daily * 20 + trafficNoise() * 10 + (incident ? 260 : 0),
    p95: 320 + daily * 60 + trafficNoise() * 40 + (incident ? 900 : 0),
  };
});

// The last day is still being counted: drawn dashed and hatched.
const signupNoise = random(5);
const signups = Array.from({ length: 21 }, (_, index) => {
  const partial = index === 20;
  const full = Math.round(380 + index * 9 + signupNoise() * 60);
  return {
    day: new Date(today - (20 - index) * day),
    signups: partial ? Math.round(full * 0.45) : full,
    activated: Math.round((partial ? full * 0.45 : full) * 0.42),
    partial,
  };
});

const channelNoise = random(13);
const channels = Array.from({ length: 12 }, (_, index) => ({
  week: new Date(Date.UTC(2026, 8, 21) + index * 7 * day),
  organic: Math.round(5200 + index * 120 + channelNoise() * 600),
  paid: Math.round(3100 + Math.sin(index / 2) * 700 + channelNoise() * 300),
  referral: Math.round(1400 + index * 60 + channelNoise() * 200),
  email: Math.round(900 + channelNoise() * 300),
}));

const services = [
  'API',
  'Search',
  'Exports',
  'Ingestion',
  'Billing',
  'Auth',
  'Webhooks',
  'Notifications',
];
const serviceNoise = random(17);
const serviceLatency = Array.from({ length: 14 }, (_, index) => ({
  day: new Date(today - (13 - index) * day),
  ...Object.fromEntries(
    services.map((name, rank) => [
      name,
      Math.round(80 + rank * 22 + serviceNoise() * 30 + Math.sin(index) * 8),
    ])
  ),
})) as ({ day: Date } & Record<string, number>)[];

// Ingestion pauses for a few hours: the line breaks instead of inventing values.
const ingestionNoise = random(19);
const ingestion = Array.from({ length: 48 }, (_, index) => ({
  hour: new Date(today - (47 - index) * hour),
  rows:
    index >= 20 && index < 26
      ? null
      : Math.round(42_000 + ingestionNoise() * 9000),
}));

const countries = [
  ['United States', 48_200, 44_100],
  ['Germany', 21_900, 23_400],
  ['France', 17_400, 15_200],
  ['United Kingdom', 15_800, 16_100],
  ['Japan', 11_200, 8_900],
  ['Canada', 9_400, 9_000],
  ['Brazil', 6_100, 4_300],
  ['Other', 12_300, 11_800],
] as const;

const plans = [
  { plan: 'Enterprise annual with premium support', revenue: 182_000 },
  { plan: 'Business monthly self-serve', revenue: 96_500 },
  { plan: 'Starter monthly self-serve', revenue: 41_200 },
  { plan: 'Education and nonprofit discount', revenue: 12_800 },
];

// Response times bucketed by 50 ms: numbers draw a linear axis.
const histogramNoise = random(23);
const responseTimes = Array.from({ length: 24 }, (_, index) => ({
  bucket: index * 50,
  requests: Math.round(
    9000 * Math.exp(-((index - 4) ** 2) / 10) + 300 + histogramNoise() * 200
  ),
}));

const pages = [
  { path: '/', visitors: 18_420, previous: 16_900, bounce: '41%' },
  { path: '/pricing', visitors: 6_210, previous: 6_480, bounce: '33%' },
  { path: '/docs', visitors: 4_870, previous: 3_920, bounce: '28%' },
  { path: '/blog/lakehouse', visitors: 2_960, previous: null, bounce: '62%' },
  { path: '/signup', visitors: 2_410, previous: 2_390, bounce: '18%' },
  { path: '/changelog', visitors: 1_380, previous: 1_610, bounce: '47%' },
  { path: '/careers', visitors: 920, previous: 840, bounce: '52%' },
  { path: '/security', visitors: 610, previous: 590, bounce: '39%' },
  { path: '/about', visitors: 470, previous: 520, bounce: '44%' },
  { path: '/legal/terms', visitors: 210, previous: 190, bounce: '71%' },
];
type Exit = { page: string | null; visits: number };
const route: { page: string; visits: number; exits: Exit[] }[] = [
  {
    page: '/',
    visits: 18_420,
    exits: [
      { page: '/docs', visits: 3_120 },
      { page: '/blog/lakehouse', visits: 1_840 },
      { page: '/careers', visits: 520 },
      { page: null, visits: 5_960 },
    ],
  },
  {
    page: '/pricing',
    visits: 6_210,
    exits: [
      { page: '/docs', visits: 940 },
      { page: '/security', visits: 410 },
      { page: null, visits: 1_480 },
    ],
  },
  {
    page: '/signup',
    visits: 2_410,
    exits: [
      { page: '/pricing', visits: 260 },
      { page: null, visits: 540 },
    ],
  },
  {
    page: '/welcome',
    visits: 1_290,
    exits: [
      { page: '/docs/quickstart', visits: 610 },
      { page: '/settings', visits: 230 },
      { page: null, visits: 180 },
    ],
  },
];

const sources = [
  { source: 'google.com', visitors: 12_300, previous: 11_200 },
  { source: 'Direct', visitors: 8_150, previous: 8_400 },
  { source: 'news.ycombinator.com', visitors: 3_420, previous: 900 },
  { source: 'github.com', visitors: 1_960, previous: 1_810 },
  { source: 'linkedin.com', visitors: 740, previous: 820 },
];

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
const revenueAndConversion = months.map((month, index) => ({
  month,
  revenue: [42, 48, 45, 62, 71, 78][index]!,
  forecast: [40, 46, 52, 58, 64, 70][index]!,
  conversion: [2.4, 2.7, 2.5, 3.1, 3.4, 3.8][index]!,
}));

function seconds(value: number) {
  return `${Number(value.toFixed(2))}s`;
}
function milliseconds(value: number) {
  return `${Math.round(value)} ms`;
}
const usd = { kind: 'currency', currency: 'USD' } as const;
const count = { kind: 'count' } as const;

type Traffic = (typeof traffic)[number];
const statusSeries: [ChartSeries<Traffic>, ...ChartSeries<Traffic>[]] = [
  {
    id: 'ok',
    label: '2xx',
    mark: 'bar',
    stack: 'status',
    value: row => row.ok,
  },
  {
    id: '4xx',
    label: '4xx',
    mark: 'bar',
    stack: 'status',
    value: row => row.clientErrors,
    color: 'var(--atbl-chart-5)',
  },
  {
    id: '5xx',
    label: '5xx',
    mark: 'bar',
    stack: 'status',
    value: row => row.serverErrors,
    color: 'var(--atbl-chart-2)',
  },
];

function WebAnalytics() {
  const [page, setPage] = useState<string | null>(null);
  const [source, setSource] = useState<string | null>(null);
  const [goal, setGoal] = useState(route.at(-1)!.page);
  // The funnel ends at its goal, so only later steps can become one.
  const funnel = route.slice(
    0,
    route.findIndex(step => step.page === goal) + 1
  );
  function goalEntries(path: string) {
    return route.slice(1).some(step => step.page === path) && path !== goal
      ? [
          {
            id: 'goal',
            label: 'Set as funnel goal',
            icon: <Goal />,
            onSelect: () => setGoal(path),
          },
        ]
      : [];
  }
  function pageMenu(path: string) {
    return [
      [
        {
          id: 'filter',
          label: page === path ? 'Clear filter' : 'Filter by page',
          icon: <Filter />,
          primary: true,
          onSelect: () => setPage(current => (current === path ? null : path)),
        },
        ...goalEntries(path),
      ],
      [
        {
          id: 'open',
          label: 'Open page',
          icon: <ExternalLink />,
          href: `https://altertable.ai${path}`,
          newTab: true,
        },
      ],
    ];
  }
  return (
    <>
      <Example
        title="Funnel flow"
        component="FunnelFlow"
        description={`Visits reaching ${goal} through each step, and where the others went. Make another step the goal from its menu.`}
        span={2}
      >
        <FunnelFlow
          ariaLabel="Funnel steps"
          loading={useLoading()}
          rows={useRows(funnel)}
          id={step => step.page}
          label={step => step.page}
          value={step => step.visits}
          unit={{ one: 'visit', other: 'visits' }}
          valueFormat={count}
          columns={5}
          menu={step => pageMenu(step.page)}
          exits={(step, index) => (
            <RankedList
              ariaLabel={
                index === route.length - 1
                  ? 'After the goal'
                  : `Instead of step ${index + 2}`
              }
              rows={step.exits}
              id={exit => exit.page ?? 'left'}
              label={exit => exit.page ?? 'Left the site'}
              value={exit => exit.visits}
              valueFormat={count}
              selected={exit => exit.page !== null && exit.page === page}
              menu={exit => (exit.page === null ? [] : pageMenu(exit.page))}
            />
          )}
        />
      </Example>
      <Example
        title="Top pages"
        component="RankedList"
        description="Press a page to filter by it; right-click for more."
      >
        <RankedList
          ariaLabel="Top pages"
          loading={useLoading()}
          rows={useRows(pages)}
          id={row => row.path}
          label={row => row.path}
          value={row => row.visitors}
          previous="previous"
          favorableDirection="up"
          detail={row => row.bounce}
          headings={{ label: 'Page', detail: 'Bounce', value: 'Visitors' }}
          valueFormat={count}
          limit={8}
          selected={row => row.path === page}
          menu={row => [
            [
              {
                id: 'filter',
                label: page === row.path ? 'Clear filter' : 'Filter by page',
                icon: <Filter />,
                primary: true,
                onSelect: () =>
                  setPage(current => (current === row.path ? null : row.path)),
              },
              ...goalEntries(row.path),
            ],
            [
              {
                id: 'copy',
                label: 'Copy page URL',
                icon: <Copy />,
                onSelect: () =>
                  void navigator.clipboard.writeText(
                    `https://altertable.ai${row.path}`
                  ),
              },
              {
                id: 'open',
                label: 'Open page',
                icon: <ExternalLink />,
                href: `https://altertable.ai${row.path}`,
                newTab: true,
              },
            ],
          ]}
        />
      </Example>
      <Example
        title="Sources"
        component="RankedList"
        description="Press a source to filter by it. Without headings, numbers take only the room they need."
      >
        <RankedList
          ariaLabel="Top sources"
          loading={useLoading()}
          rows={useRows(sources)}
          id={row => row.source}
          label={row => (
            <>
              <Globe size={14} aria-hidden />
              {row.source}
            </>
          )}
          value={row => row.visitors}
          previous="previous"
          favorableDirection="up"
          valueFormat={count}
          color="var(--atbl-chart-3)"
          selected={row => row.source === source}
          menu={row => [
            [
              {
                id: 'filter',
                label:
                  source === row.source ? 'Clear filter' : 'Filter by source',
                icon: <Filter />,
                primary: true,
                onSelect: () =>
                  setSource(current =>
                    current === row.source ? null : row.source
                  ),
              },
            ],
          ]}
        />
      </Example>
    </>
  );
}

// A funnel query's rows: users reaching each step, by plan.
const funnelRows = (
  [
    ['Free plan', [1000, 600, 240, 90]],
    ['Trial', [500, 400, 300, 160]],
  ] as const
).flatMap(([plan, counts]) =>
  (
    [
      ['visit', 'Visited'],
      ['signup', 'Signed up'],
      ['activate', 'Activated'],
      ['pay', 'Paid'],
    ] as const
  ).map(([step, stepLabel], index) => ({
    plan,
    step,
    stepLabel,
    users: counts[index] ?? 0,
  }))
);

// A retention query's rows: each signup cohort's share retained by week.
const retentionRows = (
  [
    ['Nov 2 signups', 1000, [1, 0.47, 0.39, 0.34, 0.31, 0.29]],
    ['Nov 9 signups', 800, [1, 0.52, 0.44, 0.4, 0.37]],
    ['Nov 16 signups', 900, [1, 0.55, 0.47, 0.42]],
  ] as const
).flatMap(([cohort, cohortSize, rates]) =>
  rates.map((rate, week) => ({
    cohort,
    cohortSize,
    week,
    rate,
    retained: Math.round(rate * cohortSize),
    partial: week === rates.length - 1,
  }))
);

// A paths query's rows: the events each path went through, and how it ended.
const journeyRows = [
  {
    events: ['Signed up', 'Workspace created', 'Report created', 'Subscribed'],
    users: 460,
    outcome: 'converted',
  },
  {
    events: [
      'Signed up',
      'Workspace created',
      'Integration connected',
      'Subscribed',
    ],
    users: 240,
    outcome: 'converted',
  },
  {
    events: ['Signed up', 'Workspace created'],
    users: 180,
    outcome: 'dropped',
  },
  {
    events: ['Signed up', 'Documentation viewed', 'Workspace created'],
    users: 80,
    outcome: 'truncated',
  },
  {
    events: ['Signed up', 'Documentation viewed'],
    users: 40,
    outcome: 'dropped',
  },
] as const;

function Charts() {
  const operations = useChartLink();
  const [zoom, setZoom] = useState<ChartRange | null>(null);
  return (
    <Examples>
      <ExampleSection
        title="Trends over time"
        description="How a measure moves over time: lines, areas, and bars on a time axis."
      >
        <Example
          title="Area with callouts"
          component="Chart"
          description="The highest and the latest value are labeled on the plot."
        >
          <Chart
            ariaLabel="Median page load time by day"
            loading={useLoading()}
            rows={useRows(loadTimes)}
            x={row => row.day}
            valueFormat={seconds}
            series={[
              {
                id: 'load',
                label: 'Median load time',
                mark: 'area',
                value: row => row.seconds,
                callouts: ['max', 'last'],
              },
            ]}
          />
        </Example>
        <Example
          title="Period comparison on two axes"
          component="Chart"
          description="Revenue against the previous 30 days; orders on the right axis."
        >
          <Chart
            ariaLabel="Daily revenue compared with the previous 30 days"
            loading={useLoading()}
            rows={useRows(revenue)}
            x={row => row.day}
            valueFormat={usd}
            series={[
              {
                id: 'revenue',
                label: 'Revenue',
                mark: 'line',
                value: row => row.revenue,
                previous: row => row.previousRevenue,
                callouts: ['last'],
              },
              {
                id: 'orders',
                label: 'Orders',
                mark: 'bar',
                axis: 'end',
                value: row => row.orders,
                valueFormat: count,
                color: 'var(--atbl-chart-other)',
              },
            ]}
          />
        </Example>
        <Example
          title="Incomplete latest period"
          component="Chart"
          description="Today is still being counted: dashed line, hatched bar."
        >
          <Chart
            ariaLabel="Daily signups and activations"
            loading={useLoading()}
            rows={useRows(signups)}
            x={row => row.day}
            valueFormat={count}
            series={[
              {
                id: 'signups',
                label: 'Signups',
                mark: 'bar',
                value: row => row.signups,
                partial: row => row.partial,
              },
              {
                id: 'activated',
                label: 'Activated',
                mark: 'line',
                value: row => row.activated,
                partial: row => row.partial,
                callouts: ['last'],
              },
            ]}
          />
        </Example>
        <Example
          title="Stacked areas"
          component="Chart"
          description="Weekly visits by channel add up to the total."
        >
          <Chart
            ariaLabel="Weekly visits by channel"
            loading={useLoading()}
            rows={useRows(channels)}
            x={row => row.week}
            valueFormat={count}
            series={[
              {
                id: 'organic',
                label: 'Organic',
                mark: 'area',
                stack: 'visits',
                value: row => row.organic,
              },
              {
                id: 'paid',
                label: 'Paid',
                mark: 'area',
                stack: 'visits',
                value: row => row.paid,
              },
              {
                id: 'referral',
                label: 'Referral',
                mark: 'area',
                stack: 'visits',
                value: row => row.referral,
              },
              {
                id: 'email',
                label: 'Email',
                mark: 'area',
                stack: 'visits',
                value: row => row.email,
              },
            ]}
          />
        </Example>
        <GroupedRowsExample />
        <Example
          title="Grouped bars"
          component="Chart"
          description="Channels side by side, week by week."
        >
          <Chart
            ariaLabel="Weekly visits by channel, grouped"
            loading={useLoading()}
            rows={useRows(channels.slice(-6))}
            x={row => row.week}
            valueFormat={count}
            series={[
              {
                id: 'organic',
                label: 'Organic',
                mark: 'bar',
                value: row => row.organic,
              },
              {
                id: 'paid',
                label: 'Paid',
                mark: 'bar',
                value: row => row.paid,
              },
              {
                id: 'referral',
                label: 'Referral',
                mark: 'bar',
                value: row => row.referral,
              },
            ]}
          />
        </Example>
        <Example
          title="Many series"
          component="Chart"
          description="Eight services: the legend highlights and hides each one."
        >
          <Chart
            ariaLabel="Daily p50 latency by service"
            loading={useLoading()}
            rows={useRows(serviceLatency)}
            x={row => row.day}
            valueFormat={milliseconds}
            series={
              services.map(name => ({
                id: name,
                label: name,
                value: (row: (typeof serviceLatency)[number]) => row[name],
              })) as [
                ChartSeries<(typeof serviceLatency)[number]>,
                ...ChartSeries<(typeof serviceLatency)[number]>[],
              ]
            }
          />
        </Example>
        <Example
          title="Gaps in the data"
          component="Chart"
          description="Missing hours break the line instead of inventing values."
        >
          <Chart
            ariaLabel="Rows ingested per hour"
            loading={useLoading()}
            rows={useRows(ingestion)}
            x={row => row.hour}
            valueFormat={count}
            series={[
              {
                id: 'rows',
                label: 'Rows ingested',
                mark: 'area',
                value: row => row.rows,
              },
            ]}
          />
        </Example>
        <Example
          title="Kept zoom"
          component="Chart"
          description={
            zoom
              ? `Showing ${zoom.start.toISOString().slice(0, 13)}h – ${zoom.end.toISOString().slice(0, 13)}h`
              : 'Drag across the plot to zoom; the app keeps the window.'
          }
        >
          <Chart
            ariaLabel="Hourly requests, kept zoom"
            loading={useLoading()}
            rows={useRows(traffic)}
            x={row => row.hour}
            valueFormat={count}
            zoom={zoom}
            onZoomChange={setZoom}
            horizontalGrid={false}
            height={160}
            series={[
              {
                id: 'requests',
                label: 'Requests',
                mark: 'area',
                value: row => row.ok + row.clientErrors + row.serverErrors,
              },
            ]}
          />
        </Example>
      </ExampleSection>
      <ExampleSection
        title="Compare categories"
        description="Which categories lead, ranked or plotted along a value axis."
      >
        <Example
          title="Categories with actions"
          component="Chart"
          description="Each country label opens its actions; right-click any bar."
        >
          <Chart
            ariaLabel="Revenue by country"
            loading={useLoading()}
            rows={useRows(countries)}
            x={([country]) => country}
            valueFormat={usd}
            menu={([country]) => [
              [
                {
                  id: 'filter',
                  label: `Filter by ${country}`,
                  icon: <Filter />,
                  primary: true,
                  onSelect: () => console.info('filter', country),
                },
                {
                  id: 'open',
                  label: `Open ${country}`,
                  icon: <ExternalLink />,
                  href: `https://en.wikipedia.org/wiki/${country}`,
                  newTab: true,
                },
              ],
            ]}
            series={[
              {
                id: 'revenue',
                label: 'Revenue',
                mark: 'bar',
                value: ([, value]) => value,
                previous: ([, , previous]) => previous,
              },
            ]}
            comparisonLabel="Last year"
          />
        </Example>
        <Example
          title="Long category labels"
          component="Chart"
          description="Bars run across when their names no longer fit under them."
        >
          <Chart
            ariaLabel="Revenue by plan"
            loading={useLoading()}
            rows={useRows(plans)}
            x={row => row.plan}
            valueFormat={usd}
            series={[
              {
                id: 'revenue',
                label: 'Revenue',
                mark: 'bar',
                value: row => row.revenue,
              },
            ]}
          />
        </Example>
        <HorizontalComparisonExample />
        <HorizontalChangeExample />
        <Example
          title="Numeric axis"
          component="Chart"
          description="Response-time buckets plot on a linear axis."
        >
          <Chart
            ariaLabel="Requests by response time"
            loading={useLoading()}
            rows={useRows(responseTimes)}
            x={row => row.bucket}
            xLabel="Response time (ms)"
            yLabel="Requests"
            xFormat={count}
            valueFormat={count}
            series={[
              {
                id: 'requests',
                label: 'Requests',
                mark: 'bar',
                value: row => row.requests,
              },
            ]}
          />
        </Example>
      </ExampleSection>
      <ExampleSection
        title="Parts of a whole"
        description="How a total splits into its parts."
      >
        <Example
          title="PieChart"
          component="PieChart"
          description="Parts of a whole."
        >
          <PieChart
            loading={useLoading()}
            ariaLabel="Visits by channel"
            unit="visits"
            rows={useRows([
              { id: 'organic', label: 'Organic', value: 5400 },
              { id: 'paid', label: 'Paid', value: 2600 },
              { id: 'referral', label: 'Referral', value: 1300 },
              { id: 'email', label: 'Email', value: 700 },
            ])}
            id="id"
            label="label"
            value="value"
          />
        </Example>
        <Example
          title="Breakdown"
          component="Breakdown"
          description="Shares of an observed total. What the parts leave is hatched; press a part to filter."
        >
          <Breakdown
            ariaLabel="Activity by source"
            loading={useLoading()}
            total={26}
            remainderLabel="Unattributed"
            rows={[
              { id: 'http', label: 'HTTP', value: 12 },
              { id: 'postgres', label: 'Postgres', value: 8 },
              { id: 'queue', label: 'Queue', value: 0 },
            ]}
            id="id"
            label="label"
            value="value"
            itemActions={item => [
              {
                id: 'filter',
                label: `Filter by ${item.id}`,
                onSelect: () => console.info('filter', item.id),
              },
            ]}
          />
        </Example>
      </ExampleSection>
      <ExampleSection
        title="Relationships"
        description="How two measures move together."
      >
        <Example
          title="ScatterChart"
          component="ScatterChart"
          description="Two measures per workspace."
        >
          <ScatterChart
            loading={useLoading()}
            ariaLabel="Workspace performance"
            xLabel="Request volume"
            yLabel="Response time"
            xUnit="requests"
            yUnit="ms"
            rows={useRows(
              Array.from({ length: 24 }, (_, index) => ({
                id: `w${index}`,
                label: `Workspace ${index + 1}`,
                x: 200 + index * 90 + ((index * 37) % 160),
                y: 80 + index * 6 + ((index * 53) % 70),
              }))
            )}
            id="id"
            label="label"
            x="x"
            y="y"
          />
        </Example>
        <GroupedScatterExample />
      </ExampleSection>
      <ExampleSection
        title="Every record"
        description="One dot per record along a time or a number, packed where they bunch up."
      >
        <BeeswarmExample />
        <GroupedBeeswarmExample />
      </ExampleSection>
      <ExampleSection
        title="Around the world"
        description="An amount per country, on a flat map or a globe."
      >
        <TrafficExample />
        <WorldMapExample />
        <GlobeExample />
      </ExampleSection>
      <ExampleSection
        title="Two categories"
        description="A value at each pair of two categories, such as weekday by hour."
      >
        <HeatmapExample />
        <DivergingHeatmapExample />
      </ExampleSection>
      <ExampleSection
        title="Funnels, retention, and journeys"
        description="How people move through steps and come back."
      >
        <Example
          title="FunnelChart"
          component="FunnelChart"
          description="Filled columns convert; hatching shows the drop-off from the previous step."
        >
          <FunnelChart
            loading={useLoading()}
            ariaLabel="Activation funnel"
            unit="users"
            rows={useRows(funnelRows)}
            id="step"
            label="stepLabel"
            value="users"
            group="plan"
          />
        </Example>
        <Example
          title="RetentionChart"
          component="RetentionChart"
          description="Weeks since signup on a numeric axis; the current week is dashed."
        >
          <RetentionChart
            loading={useLoading()}
            ariaLabel="Weekly signup retention"
            unit="users"
            rows={useRows(retentionRows)}
            group="cohort"
            cohortSize="cohortSize"
            offset="week"
            offsetLabel={row => `Week ${row.week}`}
            rate="rate"
            retained="retained"
            partial="partial"
          />
        </Example>
        <Example
          title="JourneyChart"
          component="JourneyChart"
          description="Paths people take, branch by branch."
          span={2}
        >
          <JourneyChart
            loading={useLoading()}
            ariaLabel="Onboarding journey"
            unit="users"
            rows={useRows(journeyRows)}
            path="events"
            count="users"
            outcome="outcome"
          />
        </Example>
      </ExampleSection>
      <ExampleSection
        title="Linked charts"
        description="Charts that share a hover and a zoom."
      >
        <Example
          title="Requests by status"
          component="Chart"
          description="Hover or zoom here, and the latency chart follows."
        >
          <Chart
            ariaLabel="Hourly requests by status"
            link={operations}
            loading={useLoading()}
            rows={useRows(traffic)}
            x={row => row.hour}
            valueFormat={count}
            series={statusSeries}
          />
        </Example>
        <Example
          title="Latency against a target"
          component="Chart"
          description="A reference line marks the 800 ms objective."
        >
          <Chart
            ariaLabel="Hourly latency percentiles"
            link={operations}
            loading={useLoading()}
            rows={useRows(traffic)}
            x={row => row.hour}
            valueFormat={milliseconds}
            references={[{ value: 800, label: 'SLO 800 ms' }]}
            series={[
              { id: 'p50', label: 'p50', value: row => row.p50 },
              {
                id: 'p95',
                label: 'p95',
                value: row => row.p95,
                callouts: ['max'],
              },
            ]}
          />
        </Example>
      </ExampleSection>
      <ExampleSection
        title="Tables"
        description="Records that read like the charts beside them."
      >
        <TableExamples />
      </ExampleSection>
      <ExampleSection
        title="JSON specs"
        description="Charts and tables described by data alone, checked against their rows."
      >
        <SpecExamples />
      </ExampleSection>
      <ExampleSection
        title="Dashboards"
        description="Several charts composed into one view."
      >
        <WebAnalytics />
      </ExampleSection>
      <ExampleSection
        title="Tooltips, menus, and slots"
        description="Replace a chart's tooltip, menu, toolbar, or center with your own content."
      >
        <CustomTooltipExample />
        <CustomTooltipComponentExample />
        <CustomMenuExample />
        <CustomMenuComponentExample />
        <Example
          title="Chart toolbar"
          component="Chart"
          description="Drag to zoom: the toolbar names the window beside Reset zoom."
        >
          <Chart
            ariaLabel="Hourly requests, with a toolbar"
            loading={useLoading()}
            rows={useRows(traffic)}
            x="hour"
            valueFormat={count}
            horizontalGrid={false}
            height={160}
            toolbar={state =>
              state.zoom && (
                <>
                  <span>
                    {Math.round(
                      (state.zoom.end.getTime() - state.zoom.start.getTime()) /
                        hour
                    )}{' '}
                    hours
                  </span>
                  <ChartToolbarContent {...state} />
                </>
              )
            }
            series={[
              {
                id: 'requests',
                label: 'Requests',
                mark: 'area',
                value: row => row.ok + row.clientErrors + row.serverErrors,
              },
            ]}
          />
        </Example>
        <Example
          title="Pie center"
          component="PieChart"
          description="The total names its period; pointing still shows a part."
        >
          <PieChart
            loading={useLoading()}
            ariaLabel="Visits by channel, this week"
            unit="visits"
            rows={useRows([
              { id: 'organic', label: 'Organic', value: 5400 },
              { id: 'paid', label: 'Paid', value: 2600 },
              { id: 'referral', label: 'Referral', value: 1300 },
              { id: 'email', label: 'Email', value: 700 },
            ])}
            id="id"
            label="label"
            value="value"
            center={state =>
              state.active ? (
                <PieCenter {...state} />
              ) : (
                <p>
                  <strong>{state.totalText}</strong>
                  <span>visits this week</span>
                </p>
              )
            }
          />
        </Example>
        <Example
          title="Scatter tooltip"
          component="ScatterChart"
          description="The default reading, plus a derived measure."
        >
          <ScatterChart
            loading={useLoading()}
            ariaLabel="Workspace cost"
            xLabel="Requests"
            yLabel="Cost"
            xUnit="requests"
            yUnit="USD"
            rows={useRows(
              Array.from({ length: 16 }, (_, index) => ({
                id: `c${index}`,
                label: `Workspace ${index + 1}`,
                x: 400 + index * 120,
                y: 20 + index * 4 + ((index * 29) % 18),
              }))
            )}
            id="id"
            label="label"
            x="x"
            y="y"
            tooltip={reading => (
              <>
                <ScatterTooltipContent reading={reading} />
                <span>
                  {((reading.y / reading.x) * 1000).toFixed(2)} USD per 1,000
                  requests
                </span>
              </>
            )}
          />
        </Example>
        <Example
          title="Journey card"
          component="JourneyChart"
          description="The default heading, plus a note on drop-offs."
        >
          <JourneyChart
            loading={useLoading()}
            ariaLabel="Trial journey"
            unit="users"
            paths={useRows([
              {
                id: 'paid',
                steps: ['Trial started', 'Invited a teammate'].map(event => ({
                  event,
                  property: null,
                })),
                count: 320,
                converted: true,
                truncated: false,
              },
              {
                id: 'left',
                steps: ['Trial started'].map(event => ({
                  event,
                  property: null,
                })),
                count: 180,
                converted: false,
                truncated: false,
              },
            ])}
            card={step => (
              <>
                <JourneyCardContent step={step} />
                {step.outcome === 'drop-off' && <span>Worth a reminder</span>}
              </>
            )}
          />
        </Example>
      </ExampleSection>
      <ExampleSection
        title="Build a chart no component covers"
        description="Charts drawn with ChartFrame, scales, ChartAxis, and PlotLabel. All but the bullet chart were written by an agent that read only the authoring docs."
      >
        <BulletExample />
        <ExampleSlot title="Waterfall" component="ChartFrame" span={2}>
          <AgentWaterfall />
        </ExampleSlot>
        <ExampleSlot title="Dumbbell" component="ChartFrame" span={2}>
          <AgentDumbbell />
        </ExampleSlot>
        <ExampleSlot title="Calendar" component="ChartFrame" span={2}>
          <AgentCalendar />
        </ExampleSlot>
        <ExampleSlot title="Timeline" component="ChartFrame" span={2}>
          <AgentTimeline />
        </ExampleSlot>
        <ExampleSlot title="Histogram" component="ChartFrame" span={2}>
          <AgentHistogram />
        </ExampleSlot>
        <ExampleSlot title="Box plot" component="ChartFrame" span={2}>
          <AgentBoxPlot />
        </ExampleSlot>
        <ExampleSlot title="Slope" component="ChartFrame" span={2}>
          <AgentSlope />
        </ExampleSlot>
        <ExampleSlot title="Small multiples" component="ChartFrame" span={2}>
          <AgentSmallMultiples />
        </ExampleSlot>
        <ExampleSlot title="Forecast range" component="ChartFrame" span={2}>
          <AgentForecast />
        </ExampleSlot>
        <ExampleSlot title="Bump" component="ChartFrame" span={2}>
          <AgentBump />
        </ExampleSlot>
        <ExampleSlot title="Diverging bars" component="ChartFrame" span={2}>
          <AgentLikert />
        </ExampleSlot>
        <ExampleSlot
          title="From a brief: on-call load"
          component="Heatmap, RankedList"
          span={2}
        >
          <AgentOnCall />
        </ExampleSlot>
      </ExampleSection>
      <ExampleSection
        title="Edge cases"
        description="Extreme, missing, and zero values. The Data control covers empty and short results."
      >
        <Example
          title="Measured zero"
          component="BarChart"
          description="A zero is a reading, not missing data."
        >
          <BarChart
            items={[{ id: 'zero', label: 'Measured zero', value: 0 }]}
            unit="events"
            ariaLabel="Measured zero"
          />
        </Example>
        <Example
          title="Extreme magnitudes"
          component="BarChart"
          description="One value a million times the other."
        >
          <BarChart
            items={[
              { id: 'large', label: 'Large', value: 1_000_000 },
              { id: 'tiny', label: 'Tiny', value: 1 },
            ]}
            unit="events"
            ariaLabel="Extreme magnitudes"
          />
        </Example>
        <Example
          title="Skipped values"
          component="BarChart"
          description="Values that are not finite numbers draw no bar."
        >
          <BarChart
            items={[
              { id: 'north', label: 'North', value: 12 },
              { id: 'south', label: 'South', value: Number.NaN },
              { id: 'east', label: 'East', value: 7 },
              { id: 'west', label: 'West', value: Number.POSITIVE_INFINITY },
            ]}
            unit="events"
            ariaLabel="Skipped values"
          />
        </Example>
        <Example
          title="Dominant share"
          component="Breakdown"
          description="One part takes most of the total, with a remainder."
        >
          <Breakdown
            ariaLabel="Dominant share"
            total={100}
            rows={[
              { id: 'dominant', label: 'Dominant', value: 90 },
              { id: 'small', label: 'Small', value: 3 },
            ]}
            id="id"
            label="label"
            value="value"
          />
        </Example>
        <Example
          title="Zero total"
          component="Breakdown"
          description="Nothing was recorded, so there are no shares."
        >
          <Breakdown
            ariaLabel="Zero total"
            total={0}
            rows={[{ id: 'zero', label: 'Measured zero', value: 0 }]}
            id="id"
            label="label"
            value="value"
          />
        </Example>
        <Example
          title="Many categories"
          component="BarChart"
          description="Forty categories turn into rows, so every label stays readable."
        >
          <BarChart
            items={Array.from({ length: 40 }, (_, index) => ({
              id: String(index),
              label: `Day ${index + 1}`,
              value: index % 7,
            }))}
            unit="events"
            ariaLabel="Many categories"
          />
        </Example>
      </ExampleSection>
      <ExampleSection
        title="Deprecated"
        description="Earlier components that now render with Chart. Use Chart for new work."
      >
        <Example
          title="ComposedChart"
          component="ComposedChart"
          description="Recharts-style parts: bars and an area on the left axis, a line on the right."
          span={2}
        >
          <ComposedChart
            data={revenueAndConversion}
            ariaLabel="Monthly revenue, forecast, and conversion"
          >
            <ComposedChart.XAxis dataKey="month" />
            <ComposedChart.YAxis yAxisId="revenue" unit="k€" />
            <ComposedChart.YAxis
              yAxisId="conversion"
              orientation="right"
              tickFormatter={value => `${value}%`}
            />
            <ComposedChart.ReferenceLine
              yAxisId="revenue"
              y={60}
              label="Target"
            />
            <ComposedChart.Area
              dataKey="forecast"
              name="Forecast"
              yAxisId="revenue"
            />
            <ComposedChart.Bar
              dataKey="revenue"
              name="Revenue"
              yAxisId="revenue"
            />
            <ComposedChart.Line
              dataKey="conversion"
              name="Conversion"
              yAxisId="conversion"
            />
          </ComposedChart>
        </Example>
        <Example
          title="LineChart"
          component="LineChart"
          description="Items with values over time."
        >
          <LineChart
            loading={useLoading()}
            ariaLabel="Weekly organic visits"
            unit="visits"
            items={useRows(channels).map(row => ({
              id: row.week.toISOString(),
              label: row.week.toISOString().slice(0, 10),
              value: row.organic,
            }))}
          />
        </Example>
        <Example
          title="AreaChart"
          component="AreaChart"
          description="Items as a filled area."
        >
          <AreaChart
            loading={useLoading()}
            ariaLabel="Weekly paid visits"
            unit="visits"
            items={useRows(channels).map(row => ({
              id: row.week.toISOString(),
              label: row.week.toISOString().slice(0, 10),
              value: row.paid,
            }))}
          />
        </Example>
        <Example
          title="BarChart"
          component="BarChart"
          description="Items as categories."
          span={2}
        >
          <BarChart
            loading={useLoading()}
            ariaLabel="Revenue by country, items"
            unit="USD"
            items={useRows(countries).map(([country, value]) => ({
              id: country,
              label: country,
              value,
            }))}
          />
        </Example>
      </ExampleSection>
    </Examples>
  );
}

createRoot(document.getElementById('root')!).render(
  // Keep the page off the window edges, narrower on phones.
  <main
    style={{
      padding:
        'var(--atbl-space-lg) clamp(var(--atbl-space-md), 4vw, var(--atbl-space-xl))',
    }}
  >
    <WithVariants>
      <Charts />
    </WithVariants>
  </main>
);

const pageRows = pages.map((row, index) => ({
  ...row,
  section: row.path.startsWith('/blog')
    ? 'Blog'
    : row.path.startsWith('/docs')
      ? 'Docs'
      : 'Product',
  bounceRate: Number.parseInt(row.bounce, 10) / 100,
  signups: Math.round(row.visitors * (0.012 + (index % 4) * 0.006)),
}));
const dailyTraffic = Array.from({ length: 7 }, (_, day) => {
  const hours = traffic.slice(day * 24, day * 24 + 24);
  const errors = hours.reduce(
    (sum, row) => sum + row.clientErrors + row.serverErrors,
    0
  );
  return {
    day: new Date(Date.UTC(2026, 11, 10 + day)).toISOString().slice(0, 10),
    requests: hours.reduce(
      (sum, row) => sum + row.ok + row.clientErrors + row.serverErrors,
      0
    ),
    errors,
    previousErrors: Math.round(errors * (0.8 + (day % 3) * 0.15)),
  };
});
const sessions = Array.from({ length: 1_000 }, (_, index) => ({
  id: `session-${index + 1}`,
  page: pages[(index * 7) % pages.length]!.path,
  started: new Date(Date.UTC(2026, 11, 1) + index * 2_591_000).toISOString(),
  duration: (index * 7_919) % 1_800,
  events: (index * 37) % 61,
}));
function duration(value: number) {
  const seconds = Math.round(value);
  return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;
}

function TableExamples() {
  const link = useChartLink();
  const [opened, setOpened] = useState<string>();
  const loading = useLoading();
  const rows = useRows(pageRows);
  const days = useRows(dailyTraffic);
  const [find, setFind] = useState('');
  const found = rows.filter(row =>
    row.path.toLowerCase().includes(find.trim().toLowerCase())
  );
  return (
    <>
      <Example
        title="Top pages"
        component="Table"
        description="Bars, changes, totals, categories, and definitions. Right-click a cell, or press Shift+F10, for more."
        span={2}
      >
        <div style={{ marginBlockEnd: 'var(--atbl-space-sm)' }}>
          <SearchField
            label="Find pages"
            placeholder="Find pages"
            size="compact"
            value={find}
            onChange={setFind}
            status={
              find.trim() ? `${found.length} of ${rows.length}` : undefined
            }
          />
        </div>
        <Table
          ariaLabel="Top pages"
          loading={loading}
          rows={found}
          id="path"
          highlight={(text, column) => {
            const match =
              column === 'path' ? matchSearchText(text, find) : undefined;
            return match?.ranges.length ? <SearchMatch match={match} /> : text;
          }}
          defaultSort={{ column: 'visitors', direction: 'descending' }}
          itemActions={row => [
            {
              id: 'open',
              label: 'Open page',
              primary: true,
              onSelect: () => setOpened(row.path),
            },
          ]}
          columns={[
            { id: 'path', label: 'Page', value: 'path' },
            {
              id: 'section',
              label: 'Section',
              value: 'section',
              category: true,
            },
            {
              id: 'visitors',
              label: 'Visitors',
              type: 'number',
              value: 'visitors',
              valueFormat: count,
              unit: 'visitors',
              bar: true,
              previous: 'previous',
              favorableDirection: 'up',
              total: 'sum',
            },
            {
              id: 'signups',
              label: 'Signups',
              type: 'number',
              value: 'signups',
              valueFormat: count,
              total: 'sum',
            },
            {
              id: 'bounceRate',
              label: 'Bounce',
              description: 'Share of visits that leave after this one page.',
              priority: 'low',
              type: 'number',
              value: 'bounceRate',
              valueFormat: { kind: 'ratio' },
              total: 'average',
            },
          ]}
        />
        <output aria-label="Opened page">{opened ?? ''}</output>
      </Example>
      <Example
        title="Requests by day"
        component="Table"
        description="Linked to the chart: hover a row to find its day."
      >
        <Table
          ariaLabel="Requests by day"
          link={link}
          loading={loading}
          rows={days}
          id="day"
          columns={[
            { id: 'day', label: 'Day', type: 'datetime', value: 'day' },
            {
              id: 'requests',
              label: 'Requests',
              type: 'number',
              value: 'requests',
              valueFormat: count,
              bar: true,
              total: 'sum',
            },
            {
              id: 'errors',
              label: 'Errors',
              type: 'number',
              value: 'errors',
              valueFormat: count,
              previous: 'previousErrors',
              favorableDirection: 'down',
              total: 'sum',
            },
          ]}
        />
      </Example>
      <Example
        title="Requests over the week"
        component="Chart"
        description="Hover a day to find its row."
      >
        <Chart
          ariaLabel="Requests by day"
          link={link}
          loading={loading}
          rows={days}
          x="day"
          valueFormat={count}
          series={[
            {
              id: 'requests',
              label: 'Requests',
              mark: 'bar',
              value: 'requests',
            },
            { id: 'errors', label: 'Errors', mark: 'line', value: 'errors' },
          ]}
        />
      </Example>
      <Example
        title="Sessions"
        component="Table"
        description="1,000 rows in a scrolling window, with a sticky header and totals."
        span={2}
      >
        <Table
          ariaLabel="Sessions"
          loading={loading}
          rows={useRows(sessions)}
          id="id"
          columns={[
            { id: 'id', label: 'Session', value: 'id' },
            { id: 'page', label: 'Page', value: 'page' },
            {
              id: 'started',
              label: 'Started',
              type: 'datetime',
              value: 'started',
            },
            {
              id: 'duration',
              label: 'Duration',
              type: 'number',
              value: 'duration',
              valueFormat: duration,
              total: 'average',
            },
            {
              id: 'events',
              label: 'Events',
              type: 'number',
              value: 'events',
              valueFormat: count,
              bar: true,
              total: 'sum',
            },
          ]}
        />
      </Example>
    </>
  );
}
