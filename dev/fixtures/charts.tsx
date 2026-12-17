import { Grid, GridItem, Stack } from '@altertable/data-app-react';
import {
  Chart,
  DataWidget,
  injectDataAppStyles,
  useChartLink,
  type ChartSeries,
} from '@altertable/data-app-react/ui';
import { applyAppearance } from '@altertable/data-app/appearance';
import { createRoot } from 'react-dom/client';

// Every capability of <Chart> on one page: `?theme=dark` for the dark theme.
const params = new URLSearchParams(location.search);
injectDataAppStyles();
applyAppearance({ theme: params.get('theme') === 'dark' ? 'dark' : 'light' });

const day = 86_400_000;
const hour = 3_600_000;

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

const countries = [
  ['United States', 48_200],
  ['Germany', 21_900],
  ['France', 17_400],
  ['United Kingdom', 15_800],
  ['Japan', 11_200],
  ['Canada', 9_400],
  ['Brazil', 6_100],
  ['Other', 12_300],
] as const;

function seconds(value: number) {
  return `${Number(value.toFixed(2))}s`;
}
function milliseconds(value: number) {
  return `${Math.round(value)} ms`;
}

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

function Charts() {
  const link = useChartLink();
  return (
    <Stack>
      <Grid columns={2} minItemWidth="wide">
        <GridItem>
          <DataWidget title="Page load time">
            <Chart
              ariaLabel="Median page load time by day"
              rows={loadTimes}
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
          </DataWidget>
        </GridItem>
        <GridItem>
          <DataWidget title="Revenue vs previous period">
            <Chart
              ariaLabel="Daily revenue compared with the previous 30 days"
              rows={revenue}
              x={row => row.day}
              valueFormat={{ kind: 'currency', currency: 'USD' }}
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
                  valueFormat: { kind: 'count' },
                  color: 'var(--atbl-chart-other)',
                },
              ]}
            />
          </DataWidget>
        </GridItem>
        <GridItem>
          <DataWidget title="Requests by status">
            <Chart
              ariaLabel="Hourly requests by status"
              link={link}
              rows={traffic}
              x={row => row.hour}
              valueFormat={{ kind: 'count' }}
              series={statusSeries}
            />
          </DataWidget>
        </GridItem>
        <GridItem>
          <DataWidget title="Latency">
            <Chart
              ariaLabel="Hourly latency percentiles"
              link={link}
              rows={traffic}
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
          </DataWidget>
        </GridItem>
        <GridItem span={2}>
          <DataWidget title="Revenue by country">
            <Chart
              ariaLabel="Revenue by country"
              rows={countries}
              x={([country]) => country}
              valueFormat={{ kind: 'currency', currency: 'USD' }}
              itemActions={([country]) => [
                {
                  id: 'open',
                  label: `Open ${country}`,
                  onSelect: () => console.info(country),
                },
              ]}
              series={[
                {
                  id: 'revenue',
                  label: 'Revenue',
                  mark: 'bar',
                  value: ([, value]) => value,
                },
              ]}
            />
          </DataWidget>
        </GridItem>
      </Grid>
    </Stack>
  );
}

createRoot(document.getElementById('root')!).render(<Charts />);
