import { Grid, GridItem } from '@altertable/data-app-react';
import {
  Chart,
  ChartAxis,
  ChartFrame,
  ChartTooltipContent,
  DataWidget,
  Heatmap,
  PieChart,
  PlotLabel,
  scaleBand,
  scaleLinear,
  SectionHeading,
} from '@altertable/data-app-react/ui';
import { Copy, ExternalLink, Filter, Mail, Star } from 'lucide-react';
import { type ReactNode } from 'react';

import { useLoading } from '@/dev/fixtures/chart-variants.tsx';
import { AgentWaterfall } from '@/dev/fixtures/charts-agent.tsx';

type ExampleProps = {
  title: string;
  description: string;
  span?: 1 | 2;
  children: ReactNode;
};

function Example({ title, description, span = 1, children }: ExampleProps) {
  return (
    <GridItem span={span}>
      <DataWidget title={title} headingLevel={3} description={description}>
        {children}
      </DataWidget>
    </GridItem>
  );
}

/** Heatmaps, a chart built from ChartFrame, and custom tooltips and menus. */
export function CustomCharts() {
  const loading = useLoading();
  return (
    <>
      <SectionHeading>Heatmaps</SectionHeading>
      <Grid columns={2} minItemWidth="wide">
        <Example
          title="Heatmap"
          description="Visits by weekday and hour. Arrow keys move between cells."
          span={2}
        >
          <Heatmap
            ariaLabel="Visits by weekday and hour"
            loading={loading}
            rows={visits}
            x="hour"
            y="day"
            value="visits"
            valueLabel="Visits"
            valueFormat={{ kind: 'count' }}
            xOrder={hours}
            yOrder={days}
            itemActions={row => [
              {
                id: 'filter',
                label: `Filter to ${row.day} at ${row.hour}`,
                icon: <Filter />,
                onSelect: () => console.info('filter', row),
              },
            ]}
          />
        </Example>
        <Example
          title="Diverging heatmap"
          description="Change by team and week, around zero. Hatched cells have no data."
          span={2}
        >
          <Heatmap
            ariaLabel="Weekly change in active users by team"
            loading={loading}
            rows={changes}
            x="week"
            y="team"
            value="change"
            valueLabel="Change"
            valueFormat={{ kind: 'ratio', maximumFractionDigits: 0 }}
            midpoint={0}
          />
        </Example>
      </Grid>
      <SectionHeading>Build your own</SectionHeading>
      <Grid columns={2} minItemWidth="wide">
        <Example
          title="Bullet chart, from ChartFrame"
          description="Attainment against target. Drawn with scales, ChartAxis, and PlotLabel."
          span={2}
        >
          <QuotaBullets loading={loading} />
        </Example>
        <GridItem span={2}>
          <AgentWaterfall />
        </GridItem>
        <Example
          title="Custom tooltip"
          description="The chart's own tooltip, plus an error rate it computes."
        >
          <Chart
            ariaLabel="Requests and errors by day"
            loading={loading}
            rows={requests}
            x="day"
            valueFormat={{ kind: 'count' }}
            series={[
              { id: 'ok', label: 'Succeeded', mark: 'bar', value: 'ok' },
              { id: 'failed', label: 'Failed', mark: 'bar', value: 'failed' },
            ]}
            tooltip={reading => (
              <>
                <ChartTooltipContent reading={reading} />
                <span>
                  Error rate:{' '}
                  {(
                    (reading.row.failed /
                      (reading.row.ok + reading.row.failed)) *
                    100
                  ).toFixed(1)}
                  %
                </span>
              </>
            )}
          />
        </Example>
        <Example
          title="Custom context menu"
          description="Right-click a slice, or press it: sections of actions, then copying."
        >
          <PieChart
            ariaLabel="Revenue by plan"
            loading={loading}
            unit="USD"
            items={plans}
            menu={plan => [
              [
                {
                  id: 'filter',
                  label: `Filter by ${plan.label}`,
                  icon: <Filter />,
                  primary: true,
                  onSelect: () => console.info('filter', plan.id),
                },
                {
                  id: 'favorite',
                  label: 'Add to favorites',
                  icon: <Star />,
                  onSelect: () => console.info('favorite', plan.id),
                },
              ],
              [
                {
                  id: 'share',
                  label: 'Email this plan',
                  icon: <Mail />,
                  onSelect: () => console.info('share', plan.id),
                },
                {
                  id: 'docs',
                  label: 'Open pricing page',
                  icon: <ExternalLink />,
                  href: 'https://example.com/pricing',
                  newTab: true,
                },
                {
                  id: 'id',
                  label: 'Copy plan ID',
                  icon: <Copy />,
                  onSelect: () => navigator.clipboard.writeText(plan.id),
                },
              ],
            ]}
          />
        </Example>
      </Grid>
    </>
  );
}

type Quota = { id: string; rep: string; won: number; target: number };

const quotas: readonly Quota[] = [
  { id: 'ada', rep: 'Ada', won: 182_000, target: 150_000 },
  { id: 'grace', rep: 'Grace', won: 131_000, target: 150_000 },
  { id: 'linus', rep: 'Linus', won: 96_000, target: 120_000 },
  { id: 'margaret', rep: 'Margaret', won: 164_000, target: 160_000 },
  { id: 'alan', rep: 'Alan', won: 58_000, target: 110_000 },
];

function usd(value: number) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    notation: 'compact',
  }).format(value);
}

/** A chart the package does not ship, built only from its public pieces. */
type QuotaBulletsProps = { loading: boolean };

function QuotaBullets({ loading }: QuotaBulletsProps) {
  return (
    <ChartFrame
      ariaLabel="Quota attainment by rep"
      loading={loading}
      items={quotas}
      label={quota => quota.rep}
      reading={quota =>
        `Won: ${usd(quota.won)}\nTarget: ${usd(quota.target)}\nAttainment: ${Math.round((quota.won / quota.target) * 100)}%`
      }
      height={quotas.length * 40 + 28}
    >
      {({ width, height, measure, mark }) => {
        const gutter =
          Math.max(...quotas.map(quota => measure(quota.rep))) + 16;
        const x = scaleLinear({
          domain: [0, Math.max(...quotas.map(q => Math.max(q.won, q.target)))],
          range: [gutter, width - 48],
        });
        const y = scaleBand({
          keys: quotas.map(quota => quota.id),
          range: [0, height - 28],
          padding: 0.45,
        });
        return (
          <>
            <ChartAxis
              scale={x}
              side="bottom"
              at={height - 28}
              grid={height - 28}
              format={value => usd(Number(value))}
            />
            <ChartAxis
              scale={y}
              side="left"
              at={gutter}
              format={id => quotas.find(quota => quota.id === id)?.rep ?? ''}
            />
            {quotas.map(quota => {
              const top = y(quota.id);
              const met = quota.won >= quota.target;
              return (
                <g key={quota.id}>
                  <rect
                    {...mark(quota)}
                    x={x(0)}
                    y={top}
                    width={x(quota.won) - x(0)}
                    height={y.bandwidth}
                    rx={3}
                    style={{
                      fill: met ? 'var(--atbl-chart-1)' : 'var(--atbl-chart-2)',
                    }}
                  />
                  <line
                    x1={x(quota.target)}
                    x2={x(quota.target)}
                    y1={top - 5}
                    y2={top + y.bandwidth + 5}
                    style={{ stroke: 'var(--atbl-text)', strokeWidth: 2 }}
                  />
                  <PlotLabel
                    x={Math.max(x(quota.won), x(quota.target)) + 6}
                    y={top + y.bandwidth / 2}
                    anchor="start"
                  >
                    {Math.round((quota.won / quota.target) * 100)}%
                  </PlotLabel>
                </g>
              );
            })}
          </>
        );
      }}
    </ChartFrame>
  );
}

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const hours = Array.from({ length: 24 }, (_, hour) => `${hour}h`);

/** Busy working hours on weekdays, quieter evenings and weekends. */
const visits = days.flatMap((day, dayIndex) =>
  hours.map((hour, hourIndex) => {
    const working = hourIndex >= 9 && hourIndex <= 18;
    const weekend = dayIndex >= 5;
    const base = working ? 420 : hourIndex >= 7 && hourIndex <= 22 ? 160 : 30;
    const wave = Math.round(Math.sin((hourIndex + dayIndex * 3) / 2.3) * 40);
    return {
      day,
      hour,
      visits: Math.max(0, Math.round(base * (weekend ? 0.35 : 1)) + wave),
    };
  })
);

const teams = ['Growth', 'Platform', 'Data', 'Design', 'Support'];
const weeks = ['Nov 10', 'Nov 17', 'Nov 24', 'Dec 1', 'Dec 8', 'Dec 15'];

/** Week-over-week change, with a week Data did not report. */
const changes = teams.flatMap((team, teamIndex) =>
  weeks.flatMap((week, weekIndex) =>
    team === 'Data' && week === 'Nov 24'
      ? []
      : [
          {
            team,
            week,
            change:
              Math.round(Math.sin(teamIndex * 1.7 + weekIndex * 1.1) * 180) /
              1000,
          },
        ]
  )
);

const requests = [
  'Dec 9',
  'Dec 10',
  'Dec 11',
  'Dec 12',
  'Dec 13',
  'Dec 14',
].map((day, index) => ({
  day,
  ok: 1200 + index * 90 + (index % 2) * 140,
  failed: 20 + ((index * 37) % 60),
}));

const plans = [
  { id: 'enterprise', label: 'Enterprise', value: 48_000 },
  { id: 'team', label: 'Team', value: 26_000 },
  { id: 'starter', label: 'Starter', value: 9_000 },
];
