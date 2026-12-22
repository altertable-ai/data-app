const plans = ['Pro', 'Free', 'Team'];
const orders = Array.from({ length: 36 }, (_, index) => ({
  month: `2026-${String((index % 12) + 1).padStart(2, '0')}-01`,
  plan: plans[Math.floor(index / 12)],
  revenue: 20_000 + index * 900 + ((index * 37) % 11) * 700,
}));
// Free has no orders in March, and Pro none in the last two months.
const sparse = [
  ...['01', '02', '03', '04'].map(month => ({
    month,
    plan: 'Pro',
    orders: 40,
  })),
  ...['01', '02', '04', '05', '06'].map(month => ({
    month,
    plan: 'Free',
    orders: 25,
  })),
].map(row => ({ ...row, month: `2026-${row.month}-01` }));
const pages = [
  { page: '/pricing', visits: 4000 },
  { page: '/docs', visits: 1000 },
  { page: '/blog', visits: 400 },
];
const requests = Array.from({ length: 120 }, (_, index) => ({
  endpoint: `Request ${index + 1}`,
  ms: index === 0 ? 480 : 80 + ((index * 53) % 190),
  bytes: 200 + ((index * 97) % 900),
}));
const x = { field: 'month', type: 'temporal' };
const color = { field: 'plan', type: 'nominal' };

/** Vega-Lite specs as authors write them, with the rows a query would return. */
export const vegaLiteSpecs = {
  Lines: {
    rows: sparse,
    spec: {
      mark: 'line',
      encoding: {
        x: { ...x, title: 'Order month' },
        y: { field: 'orders', type: 'quantitative', title: 'Orders placed' },
        color,
      },
    },
  },
  'Stacked areas': {
    rows: sparse,
    spec: {
      mark: 'area',
      encoding: { x, y: { field: 'orders', type: 'quantitative' }, color },
    },
  },
  Histogram: {
    rows: requests,
    spec: {
      mark: 'bar',
      encoding: {
        x: { field: 'ms', bin: true, title: 'Duration' },
        y: { aggregate: 'count', title: 'Requests' },
      },
    },
  },
  'Missing total': {
    rows: [
      { team: 'Customer support and success', tickets: 40 },
      { team: 'Platform and infrastructure', tickets: null },
      { team: 'Data engineering and analytics', tickets: 10 },
    ],
    spec: {
      mark: 'bar',
      encoding: {
        x: { field: 'team', sort: null },
        y: { field: 'tickets', type: 'quantitative' },
      },
    },
  },
  'Horizontal bars': {
    rows: pages,
    spec: {
      mark: 'bar',
      encoding: {
        y: { field: 'page', type: 'nominal', sort: '-x', title: 'Page' },
        x: { field: 'visits', type: 'quantitative', title: 'Visits' },
      },
    },
  },
  'Stacked rows': {
    rows: orders,
    spec: {
      mark: 'bar',
      encoding: {
        y: { field: 'plan', type: 'nominal', title: 'Plan' },
        x: {
          field: 'revenue',
          aggregate: 'sum',
          type: 'quantitative',
          title: 'Revenue',
        },
        color: { field: 'month', timeUnit: 'yearquarter', type: 'ordinal' },
      },
    },
  },
  Heatmap: {
    rows: ['Mon', 'Tue'].flatMap(day =>
      [8, 9, 10].map(hour => ({ day, hour, requests: hour * day.length }))
    ),
    spec: {
      mark: 'rect',
      encoding: {
        x: { field: 'hour', type: 'ordinal', title: 'Hour' },
        y: { field: 'day', type: 'ordinal', title: 'Weekday' },
        color: { field: 'requests', type: 'quantitative' },
      },
    },
  },
  'Grouped points': {
    rows: requests.map((row, index) => ({
      ...row,
      region: ['EMEA', 'APAC'][index % 2],
    })),
    spec: {
      mark: 'point',
      encoding: {
        x: { field: 'bytes', type: 'quantitative' },
        y: { field: 'ms', type: 'quantitative' },
        color: { field: 'region', type: 'nominal' },
      },
    },
  },
  Donut: {
    rows: orders,
    spec: {
      mark: { type: 'arc', innerRadius: 60 },
      encoding: {
        theta: { field: 'revenue', aggregate: 'sum', type: 'quantitative' },
        color,
      },
    },
  },
  Scatter: {
    rows: requests,
    spec: {
      mark: 'point',
      encoding: {
        x: { field: 'bytes', type: 'quantitative', title: 'Size' },
        y: { field: 'ms', type: 'quantitative', title: 'Duration' },
        tooltip: { field: 'endpoint' },
      },
    },
  },
  'Box plot': {
    rows: requests.map((row, index) => ({ ...row, tier: `Tier ${index % 3}` })),
    spec: {
      mark: 'boxplot',
      encoding: {
        x: { field: 'tier', type: 'nominal' },
        y: { field: 'ms', type: 'quantitative', title: 'Duration' },
      },
    },
  },
  'Small multiples': {
    rows: orders,
    spec: {
      mark: 'line',
      encoding: {
        x: { ...x, title: 'Month' },
        y: { field: 'revenue', type: 'quantitative', title: 'Revenue' },
        facet: { field: 'plan' },
      },
    },
  },
  Timeline: {
    rows: [
      { task: 'Design', start: '2026-01-01', end: '2026-01-11' },
      { task: 'Build', start: '2026-01-11', end: '2026-01-31' },
    ],
    spec: {
      mark: 'bar',
      encoding: {
        y: { field: 'task', type: 'nominal', sort: null, title: 'Task' },
        x: { field: 'start', type: 'temporal', title: 'Start' },
        x2: { field: 'end', title: 'End' },
      },
    },
  },
};
