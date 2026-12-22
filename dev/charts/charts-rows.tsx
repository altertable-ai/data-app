import { Chart, ScatterChart } from '@altertable/data-app-react/ui';
import { Visualization } from '@altertable/data-app-visualization';
import {
  parseVisualization,
  type VisualizationSpec,
} from '@altertable/data-app-visualization/spec';

import { useLoading, useRows } from '@/dev/charts/chart-variants.tsx';
import { Example } from '@/dev/charts/examples.tsx';

const plans = ['Enterprise', 'Business', 'Starter'];

/** Rows as `GROUP BY week, plan` returns them. Starter launched in the fourth
 * week, so earlier weeks have no row for it. */
const revenueByPlan = Array.from({ length: 12 }, (_, week) =>
  plans.flatMap((plan, rank) =>
    plan === 'Starter' && week < 3
      ? []
      : [
          {
            week: new Date(Date.UTC(2026, 8, 28 + week * 7))
              .toISOString()
              .slice(0, 10),
            plan,
            revenue: Math.round(
              (52_000 - rank * 17_000) * (1 + week * 0.04) +
                ((week * 37 + rank * 53) % 17) * 420
            ),
          },
        ]
  )
).flat();

const usd = { kind: 'currency', currency: 'USD' } as const;

export function GroupedRowsExample() {
  return (
    <Example
      title="A series per group"
      component="Chart"
      description="One row per week and plan. Each plan becomes a series; a week without a row stays empty."
    >
      <Chart
        loading={useLoading()}
        ariaLabel="Revenue by week and plan"
        rows={useRows(revenueByPlan)}
        x="week"
        yLabel="Revenue"
        valueFormat={usd}
        series={{
          group: 'plan',
          groupOrder: plans,
          value: 'revenue',
          mark: 'bar',
          stack: 'plans',
        }}
      />
    </Example>
  );
}

const teams = [
  { team: 'Customer support', opened: 412, closed: 388, before: 365 },
  { team: 'Billing and invoicing', opened: 268, closed: 291, before: 310 },
  { team: 'Data ingestion', opened: 194, closed: 160, before: 142 },
  { team: 'Accounts', opened: 121, closed: 118, before: 133 },
  { team: 'Mobile', opened: 38, closed: 41, before: 22 },
];

export function HorizontalComparisonExample() {
  return (
    <Example
      title="Horizontal comparison"
      component="Chart"
      description="Bars across, on a linear scale from zero, with last month's value beside each."
    >
      <Chart
        loading={useLoading()}
        ariaLabel="Tickets by team"
        orientation="horizontal"
        rows={useRows(teams)}
        x="team"
        yLabel="Tickets opened"
        references={[{ value: 300, label: 'Capacity' }]}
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
        itemActions={row => [
          { id: 'open', label: `Open ${row.team}`, onSelect() {} },
        ]}
      />
    </Example>
  );
}

const changes = [
  { source: 'Search', change: 0.184 },
  { source: 'Newsletter', change: 0.072 },
  { source: 'Direct', change: -0.031 },
  { source: 'Paid social', change: -0.126 },
];

export function HorizontalChangeExample() {
  return (
    <Example
      title="Horizontal change"
      component="Chart"
      description="Losses run left of zero."
    >
      <Chart
        loading={useLoading()}
        ariaLabel="Change by source"
        orientation="horizontal"
        rows={useRows(changes)}
        x="source"
        valueFormat={{ kind: 'ratio', signed: true }}
        series={[
          { id: 'change', label: 'Change', mark: 'bar', value: 'change' },
        ]}
      />
    </Example>
  );
}

const regions = ['Europe', 'North America', 'Asia'];
const workspaces = Array.from({ length: 36 }, (_, index) => ({
  id: `w${index}`,
  workspace: `Workspace ${index + 1}`,
  requests: 200 + index * 60 + ((index * 37) % 160),
  latency: 80 + index * 4 + ((index * 53) % 70) + (index % 3) * 40,
  region: regions[index % 3] ?? '',
}));

export function GroupedScatterExample() {
  return (
    <Example
      title="Grouped scatter"
      component="ScatterChart"
      description="Points colored by region, with a key."
    >
      <ScatterChart
        loading={useLoading()}
        ariaLabel="Workspace latency by region"
        rows={useRows(workspaces)}
        id="id"
        label="workspace"
        x="requests"
        y="latency"
        group="region"
        xLabel="Request volume"
        yLabel="Response time"
        xUnit="requests"
        yUnit="ms"
      />
    </Example>
  );
}

const barSpec = {
  type: 'chart',
  orientation: 'horizontal',
  x: 'team',
  yLabel: 'Tickets',
  series: { group: 'status', value: 'tickets', mark: 'bar', stack: 'all' },
} satisfies VisualizationSpec<(typeof tickets)[number]>;
const tickets = teams.flatMap(({ team, opened, closed }) => [
  { team, status: 'Closed', tickets: closed },
  { team, status: 'Still open', tickets: Math.max(0, opened - closed) },
]);

const tableSpec = {
  type: 'table',
  id: 'team',
  defaultSort: { column: 'opened', direction: 'descending' },
  columns: [
    { id: 'team', label: 'Team', value: 'team' },
    {
      id: 'opened',
      label: 'Opened',
      type: 'number',
      value: 'opened',
      previous: 'before',
      favorableDirection: 'down',
      bar: true,
      total: 'sum',
    },
    {
      id: 'closed',
      label: 'Closed',
      type: 'number',
      value: 'closed',
      total: 'sum',
    },
    {
      id: 'updated',
      label: 'Last ticket',
      type: 'datetime',
      value: 'updated',
      priority: 'low',
      valueFormat: { kind: 'date' },
    },
  ],
} satisfies VisualizationSpec<(typeof teamRows)[number]>;
const teamRows = teams.map((row, index) => ({
  ...row,
  updated: `2026-12-${String(17 - index).padStart(2, '0')}`,
}));

const bars = parseVisualization({ spec: barSpec, rows: tickets });
const table = parseVisualization({ spec: tableSpec, rows: teamRows });

/** What an agent can draw by returning JSON alone. */
export function SpecExamples() {
  return (
    <>
      <Example
        title="Horizontal stack from JSON"
        component="Visualization"
        description="A parsed spec with a series per status."
      >
        <Visualization {...bars} ariaLabel="Tickets by team and status" />
      </Example>
      <Example
        title="Table from JSON"
        component="Visualization"
        description="Typed columns with a bar, a change, and totals."
      >
        <Visualization {...table} ariaLabel="Tickets table" />
      </Example>
    </>
  );
}
