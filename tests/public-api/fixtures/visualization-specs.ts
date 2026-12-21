import type { VisualizationSpec } from '@altertable/data-app-visualization/spec';

const rows = [
  { page: 'Pricing', visits: 100, purchases: 20, day: 'Mon' },
  { page: 'Checkout', visits: 40, purchases: 10, day: 'Tue' },
];
const steps = {
  rows,
  id: 'page',
  label: 'page',
  value: 'visits',
  unit: 'visits',
};

export const specs = {
  pie: { ...steps, showLegend: true },
  beeswarm: {
    rows: [
      { name: 'Ada', joined: '2026-01-01', plan: 'Basic' },
      { name: 'Sam', joined: '2026-02-01T10:00:00Z', plan: 'Plus' },
    ],
    label: 'name',
    x: 'joined',
    xLabel: 'Joined',
    group: 'plan',
    unit: 'people',
    height: 180,
  },
  scatter: {
    rows,
    id: 'page',
    label: 'page',
    x: 'visits',
    y: 'purchases',
    xLabel: 'Traffic',
    yLabel: 'Sales',
    xUnit: 'visits',
    yUnit: 'orders',
    xFormat: { kind: 'count' },
  },
  breakdown: { ...steps, total: 180, remainderLabel: 'Other pages' },
  heatmap: {
    rows,
    x: 'page',
    y: 'day',
    value: 'visits',
    valueLabel: 'Traffic',
    yOrder: ['Tue', 'Mon'],
  },
  'funnel-flow': steps,
  funnel: steps,
  retention: {
    rows: [
      { plan: 'Pro', users: 100, week: 0, rate: 1, active: 100 },
      { plan: 'Pro', users: 100, week: 1, rate: 0.4, active: 40 },
      { plan: 'Pro', users: 100, week: 2, rate: null, active: null },
      { plan: 'Free', users: 50, week: 0, rate: 1, active: 50 },
      { plan: 'Free', users: 50, week: 1, rate: 0.2, active: 10 },
    ],
    group: 'plan',
    cohortSize: 'users',
    offset: 'week',
    rate: 'rate',
    retained: 'active',
    unit: 'users',
  },
  journey: {
    rows: [
      { events: ['Visit', 'Pricing', 'Buy'], users: 20, end: 'converted' },
    ],
    path: 'events',
    count: 'users',
    outcome: 'end',
    unit: 'users',
  },
} satisfies Record<
  Exclude<VisualizationSpec['type'], 'chart' | 'ranked-list'>,
  unknown
>;
