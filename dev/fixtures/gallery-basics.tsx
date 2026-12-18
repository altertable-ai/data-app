import { Comparison } from '@altertable/data-app-react';
import {
  Grid,
  GridItem,
  Ranking,
  Stack,
  TextContent,
} from '@altertable/data-app-react';
import { Breakdown } from '@altertable/data-app-react/ui';
import { DataWidget } from '@altertable/data-app-react/ui';
import {
  BarChart,
  AreaChart,
  PieChart,
  FunnelChart,
  RetentionChart,
  JourneyChart,
  ScatterChart,
  ComposedChart,
} from '@altertable/data-app-react/ui';
import { DataTable } from '@altertable/data-app-react/ui';
import { KEY_SEPARATOR } from '@altertable/data-app/internal';
import { type ReactNode } from 'react';

const segments = [
  { id: 'product', label: 'Product', value: 45 },
  { id: 'services', label: 'Services', value: 35 },
  { id: 'other', label: 'Other', value: 20 },
];
const days = [
  { id: 'mon', label: 'Monday', value: 12 },
  { id: 'tue', label: 'Tuesday', value: 8 },
  { id: 'wed', label: 'Wednesday', value: 16 },
];

const ordersByChannel = [
  { id: 'web', label: 'Web', value: 84 },
  { id: 'app', label: 'App', value: 112 },
  { id: 'store', label: 'Store', value: 67 },
  { id: 'email', label: 'Email', value: 38 },
  { id: 'social', label: 'Social', value: 52 },
  { id: 'partner', label: 'Partner', value: 29 },
];
const dailyResponseTime = [
  { id: 'mon', label: 'Mon', value: 180 },
  { id: 'tue', label: 'Tue', value: 165 },
  { id: 'wed', label: 'Wed', value: 210 },
  { id: 'thu', label: 'Thu', value: 192 },
  { id: 'fri', label: 'Fri', value: 155 },
  { id: 'sat', label: 'Sat', value: 142 },
  { id: 'sun', label: 'Sun', value: 150 },
];
const monthlyStorage = [
  { id: 'jan', label: 'Jan', value: 120 },
  { id: 'feb', label: 'Feb', value: 155 },
  { id: 'mar', label: 'Mar', value: 148 },
  { id: 'apr', label: 'Apr', value: 205 },
  { id: 'may', label: 'May', value: 260 },
  { id: 'jun', label: 'Jun', value: 310 },
];

const trafficSources = [
  { id: 'direct', label: 'Direct', value: 4000 },
  { id: 'organic', label: 'Organic search', value: 3200 },
  { id: 'referral', label: 'Referral', value: 1800 },
  { id: 'social', label: 'Social', value: 1000 },
];

const revenueAndConversion = [
  { month: 'Jan', revenue: 42, forecast: 40, conversion: 2.4 },
  { month: 'Feb', revenue: 48, forecast: 46, conversion: 2.7 },
  { month: 'Mar', revenue: 45, forecast: 52, conversion: 2.5 },
  { month: 'Apr', revenue: 62, forecast: 58, conversion: 3.1 },
  { month: 'May', revenue: 71, forecast: 64, conversion: 3.4 },
  { month: 'Jun', revenue: 78, forecast: 70, conversion: 3.8 },
];

const serviceSeries = ['API', 'Search', 'Exports'].map((name, index) => ({
  key: ['service', index].join(KEY_SEPARATOR),
  name,
  dots: name !== 'Search',
  color: `var(--atbl-chart-${index + 1})`,
}));
const serviceResponseTimes = dailyResponseTime.map((day, dayIndex) => ({
  day: day.label,
  ...Object.fromEntries(
    serviceSeries.map((series, index) => [
      series.key,
      65 + index * 18 + Math.round(Math.sin(dayIndex * 1.2 + index) * 24),
    ])
  ),
}));

const workspaces = [
  { id: 'atlas', label: 'Atlas', x: 120, y: 145 },
  { id: 'birch', label: 'Birch', x: 240, y: 160 },
  { id: 'cedar', label: 'Cedar', x: 310, y: 130 },
  { id: 'delta', label: 'Delta', x: 450, y: 195 },
  { id: 'elm', label: 'Elm', x: 520, y: 180 },
  { id: 'fern', label: 'Fern', x: 610, y: 225 },
  { id: 'grove', label: 'Grove', x: 680, y: 170 },
  { id: 'harbor', label: 'Harbor', x: 760, y: 260 },
  { id: 'iris', label: 'Iris', x: 850, y: 235 },
  { id: 'juniper', label: 'Juniper', x: 920, y: 310 },
  { id: 'kite', label: 'Kite', x: 400, y: 350 },
  { id: 'linden', label: 'Linden', x: 1050, y: 280 },
];

type ExampleProps = {
  name: string;
  description: string;
  children: ReactNode;
  span?: 1 | 2;
};

function Example({ name, description, children, span = 1 }: ExampleProps) {
  return (
    <GridItem span={span}>
      <section aria-label={`${name} basic example`}>
        <DataWidget title={name} description={description}>
          {children}
        </DataWidget>
      </section>
    </GridItem>
  );
}

/** One ready example per composable data display, inside the shared visualization frame. */
export function GalleryBasics() {
  return (
    <Stack>
      <section aria-label="Charts">
        <Stack>
          <TextContent>
            <h2>Charts</h2>
            <p>
              Compare categories, follow trends, and explore shares of a whole.
            </p>
          </TextContent>
          <Grid columns={2} minItemWidth="wide">
            <Example
              name="ComposedChart"
              description="Revenue and forecast in €k on the left; conversion in % on the right."
              span={2}
            >
              <ComposedChart
                data={revenueAndConversion}
                ariaLabel="Monthly revenue, forecast, and conversion"
                margin={{ top: 12, right: 0, bottom: 0, left: 0 }}
              >
                <ComposedChart.ReferenceLine
                  yAxisId="revenue"
                  y={0}
                  stroke="var(--atbl-border)"
                />
                <ComposedChart.XAxis dataKey="month" />
                <ComposedChart.YAxis yAxisId="revenue" width={42} unit="k" />
                <ComposedChart.YAxis
                  yAxisId="conversion"
                  orientation="right"
                  width={42}
                  unit="%"
                  domain={[0, 5]}
                />
                <ComposedChart.Tooltip />
                <ComposedChart.Legend />
                <ComposedChart.Area
                  dataKey="forecast"
                  name="Forecast (€k)"
                  yAxisId="revenue"
                  stroke="var(--atbl-chart-2)"
                />
                <ComposedChart.Bar
                  dataKey="revenue"
                  name="Revenue (€k)"
                  yAxisId="revenue"
                />
                <ComposedChart.Line
                  dataKey="conversion"
                  name="Conversion (%)"
                  yAxisId="conversion"
                  stroke="var(--atbl-chart-3)"
                />
              </ComposedChart>
            </Example>
            <Example
              name="BarChart"
              description="Orders by sales channel. Compare six distinct categories."
            >
              <BarChart
                items={ordersByChannel}
                unit="orders"
                ariaLabel="Orders by sales channel"
              />
            </Example>
            <Example
              name="LineChart"
              description="Daily response time across three services over one week."
            >
              <ComposedChart
                data={serviceResponseTimes}
                ariaLabel="Response time across three services"
              >
                <ComposedChart.XAxis dataKey="day" />
                <ComposedChart.YAxis width={48} unit="ms" />
                <ComposedChart.Tooltip />
                <ComposedChart.Legend />
                {serviceSeries.map(series => (
                  <ComposedChart.Line
                    key={series.key}
                    dataKey={series.key}
                    name={series.name}
                    stroke={series.color}
                    dot={series.dots}
                  />
                ))}
              </ComposedChart>
            </Example>
            <Example
              name="AreaChart"
              description="Storage used over six months. See how total volume grows."
            >
              <AreaChart
                items={monthlyStorage}
                unit="GB"
                ariaLabel="Monthly storage used"
              />
            </Example>
            <Example
              name="PieChart"
              description="Website visits by source. Explore each channel’s share of total traffic."
            >
              <PieChart
                rows={trafficSources}
                id="id"
                label="label"
                value="value"
                unit="visits"
                ariaLabel="Traffic by source"
              />
            </Example>
            <Example
              name="ScatterChart"
              span={2}
              description="Request volume versus response time across 12 workspaces. Spot relationships and outliers."
            >
              <ScatterChart
                rows={workspaces}
                id="id"
                label="label"
                x="x"
                y="y"
                xLabel="Request volume"
                yLabel="Response time"
                xUnit="requests"
                yUnit="ms"
                ariaLabel="Workspace performance"
              />
            </Example>

            <Example
              name="FunnelChart"
              description="Activation by plan. Filled columns show conversion; hatching shows drop-off from the previous step."
            >
              <FunnelChart
                ariaLabel="Activation funnel"
                unit="users"
                rows={[
                  { plan: 'Free plan', step: 'Visited', users: 1000 },
                  { plan: 'Free plan', step: 'Signed up', users: 600 },
                  { plan: 'Free plan', step: 'Activated', users: 240 },
                  { plan: 'Paid plan', step: 'Visited', users: 500 },
                  { plan: 'Paid plan', step: 'Signed up', users: 400 },
                  { plan: 'Paid plan', step: 'Activated', users: 300 },
                ]}
                id="step"
                value="users"
                group="plan"
              />
            </Example>
            <Example
              name="RetentionChart"
              description="Users returning each week after signup. Illustrative cohorts as of Oct 9; dotted tails mark the current partial week."
            >
              <RetentionChart
                ariaLabel="Weekly signup retention"
                unit="users"
                rows={[
                  ...[1, 0.47, 0.39, 0.34, 0.31].map((rate, week) => ({
                    cohort: 'Sep 7 signups',
                    size: 1000,
                    week,
                    rate,
                    retained: Math.round(rate * 1000),
                    partial: week === 4,
                  })),
                  ...[1, 0.5, 0.43, 0.38, null].map((rate, week) => ({
                    cohort: 'Sep 14 signups',
                    size: 800,
                    week,
                    rate,
                    retained: rate === null ? null : Math.round(rate * 800),
                    partial: week === 3,
                  })),
                ]}
                group="cohort"
                cohortSize="size"
                offset="week"
                offsetLabel={row => `Week ${row.week}`}
                rate="rate"
                retained="retained"
                partial="partial"
              />
            </Example>
            <Example
              name="JourneyChart"
              span={2}
              description="Explore onboarding paths one branch at a time. Counts and flows use the Step 1 population."
            >
              <JourneyChart
                ariaLabel="Onboarding journey"
                unit="users"
                rows={[
                  {
                    events: [
                      'Signed up',
                      'Workspace created',
                      'Report created',
                      'Subscribed',
                    ],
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
                    events: [
                      'Signed up',
                      'Documentation viewed',
                      'Workspace created',
                    ],
                    users: 80,
                    outcome: 'truncated',
                  },
                  {
                    events: ['Signed up', 'Documentation viewed'],
                    users: 40,
                    outcome: 'dropped',
                  },
                  {
                    events: ['Signed up', 'Search', 'Signed up'],
                    users: 30,
                    outcome: null,
                  },
                  {
                    events: ['Signed up', 'Settings'],
                    users: 20,
                    outcome: 'truncated',
                  },
                  {
                    events: ['Signed up', 'Invite sent'],
                    users: 10,
                    outcome: 'truncated',
                  },
                ]}
                path="events"
                count="users"
                outcome="outcome"
              />
            </Example>
          </Grid>
        </Stack>
      </section>
      <section aria-label="Custom visualizations">
        <Stack>
          <TextContent>
            <h2>Custom visualizations</h2>
            <p>Purpose-built comparisons, rankings, breakdowns, and tables.</p>
          </TextContent>
          <Grid columns={2} minItemWidth="wide">
            <Example
              name="Comparison"
              description="Compare one metric across two periods."
            >
              <Comparison
                label="Recorded events"
                current={{ value: 120, formattedValue: '120' }}
                previous={{ value: 100, formattedValue: '100' }}
              />
            </Example>
            <Example
              name="Ranking"
              description="Compare ordered values; bars scale to the largest item."
            >
              <Ranking items={segments} />
            </Example>
            <Example
              name="Breakdown"
              description="Show mutually exclusive shares of an explicit total."
            >
              <Breakdown
                ariaLabel="Revenue by segment"
                total={100}
                rows={segments}
                id="id"
                label="label"
                value="value"
              />
            </Example>
            <Example
              name="DataTable"
              description="Compose a table directly when you need custom headers and cells."
            >
              <DataTable>
                <thead>
                  <tr>
                    <th scope="col">Day</th>
                    <th scope="col" data-type="number">
                      Events
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {days.map(day => (
                    <tr key={day.id}>
                      <th scope="row">{day.label}</th>
                      <td data-type="number">{day.value}</td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            </Example>
          </Grid>
        </Stack>
      </section>
    </Stack>
  );
}
