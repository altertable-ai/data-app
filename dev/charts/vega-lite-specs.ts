type VegaLiteExample = {
  title: string;
  /** What the agent or person asked for. */
  question: string;
  sql: string;
  /** The rows that query returns: plain JSON, with dates as text. */
  rows: Record<string, string | number | null>[];
  spec: object;
};

const plans = ['Free', 'Pro', 'Team'];
const months = Array.from(
  { length: 12 },
  (_, index) => `2026-${String(index + 1).padStart(2, '0')}-01`
);
const regions = ['EMEA', 'Americas', 'APAC'];

function cross<A, B, Row>(
  first: readonly A[],
  second: readonly B[],
  row: (a: A, b: B, i: number, j: number) => Row
): Row[] {
  return first.flatMap((a, i) => second.map((b, j) => row(a, b, i, j)));
}

/** A repeatable wobble between 0 and 1, so the fake data looks measured. */
function noise(seed: number) {
  const value = Math.sin(seed * 12.9898) * 43758.5453;
  return value - Math.floor(value);
}

const signups = cross(months, plans, (month, plan, i, j) => ({
  month,
  plan,
  signups: Math.round((420 - j * 130) * (1 + i * 0.06) + noise(i * 3 + j) * 90),
}));
const revenueByMonth = cross(months, plans.slice(1), (month, plan, i, j) => ({
  month,
  plan,
  revenue: Math.round(
    (18_000 + j * 9_000) * (1 + i * 0.07) + noise(i * 5 + j) * 6_000
  ),
}));

/** Common Vega-Lite charts, each with a query and the rows it would return. */
export const vegaLiteExamples: VegaLiteExample[] = [
  {
    title: 'Line',
    question: 'How are signups trending for each plan?',
    sql: `SELECT date_trunc('month', created_at) AS month,
       plan,
       count(*) AS signups
FROM users
GROUP BY ALL
ORDER BY month, plan`,
    rows: signups,
    spec: {
      mark: 'line',
      encoding: {
        x: { field: 'month', type: 'temporal' },
        y: { field: 'signups', type: 'quantitative', title: 'Signups' },
        color: { field: 'plan', type: 'nominal' },
      },
    },
  },
  {
    title: 'Area',
    question: 'How many people use the product each day?',
    sql: `SELECT date_trunc('day', timestamp) AS day,
       count(DISTINCT user_id) AS active_users
FROM events
WHERE timestamp >= '2026-03-01'
GROUP BY day
ORDER BY day`,
    rows: Array.from({ length: 31 }, (_, index) => ({
      day: `2026-03-${String(index + 1).padStart(2, '0')}`,
      active_users: Math.round(
        (index % 7 === 0 || index % 7 === 6 ? 900 : 1700) +
          index * 14 +
          noise(index) * 220
      ),
    })),
    spec: {
      mark: 'area',
      encoding: {
        x: { field: 'day', type: 'temporal' },
        y: {
          field: 'active_users',
          type: 'quantitative',
          title: 'Active users',
        },
      },
    },
  },
  {
    title: 'Stacked area',
    question: 'What does storage grow from?',
    sql: `SELECT month, kind, sum(gigabytes) AS gigabytes
FROM storage_usage
GROUP BY ALL
ORDER BY month, kind`,
    rows: cross(months, ['Backups', 'Logs', 'Tables'], (month, kind, i, j) => ({
      month,
      kind,
      gigabytes: Math.round(
        [120, 260, 340][j]! * (1 + i * [0.02, 0.05, 0.11][j]!) +
          noise(i * 7 + j) * 150
      ),
    })),
    spec: {
      mark: 'area',
      encoding: {
        x: { field: 'month', type: 'temporal' },
        y: { field: 'gigabytes', type: 'quantitative' },
        color: { field: 'kind', type: 'nominal' },
      },
    },
  },
  {
    title: 'Bar',
    question: 'Which weekdays bring the most orders?',
    sql: `SELECT strftime(created_at, '%a') AS weekday,
       count(*) AS orders
FROM orders
GROUP BY weekday`,
    rows: ['Fri', 'Mon', 'Sat', 'Sun', 'Thu', 'Tue', 'Wed'].map(
      (weekday, index) => ({
        weekday,
        orders: [612, 540, 288, 231, 655, 571, 598][index]!,
      })
    ),
    spec: {
      mark: 'bar',
      encoding: {
        x: {
          field: 'weekday',
          type: 'nominal',
          sort: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
        },
        y: { field: 'orders', type: 'quantitative', title: 'Orders' },
      },
    },
  },
  {
    title: 'Grouped bar',
    question: 'How does each region compare between quarters?',
    sql: `SELECT 'Q' || quarter(created_at) AS quarter,
       region,
       sum(amount) AS revenue
FROM orders
GROUP BY ALL
ORDER BY quarter, region`,
    rows: cross(['Q1', 'Q2', 'Q3', 'Q4'], regions, (quarter, region, i, j) => ({
      quarter,
      region,
      revenue: Math.round(
        (92_000 - j * 21_000) * (1 + i * 0.09) + noise(i * 3 + j) * 14_000
      ),
    })),
    spec: {
      mark: 'bar',
      encoding: {
        x: { field: 'quarter', type: 'ordinal', title: 'Fiscal quarter' },
        xOffset: { field: 'region' },
        y: {
          field: 'revenue',
          type: 'quantitative',
          title: 'Revenue',
          axis: { format: '$,.0f' },
        },
        color: { field: 'region', type: 'nominal' },
      },
    },
  },
  {
    title: 'Stacked bar, totaled in the spec',
    question: 'What does each quarter earn, by plan?',
    sql: `SELECT date_trunc('month', paid_at) AS month,
       plan,
       sum(amount) AS revenue
FROM invoices
GROUP BY ALL
ORDER BY month, plan`,
    rows: revenueByMonth,
    spec: {
      mark: 'bar',
      encoding: {
        x: { field: 'month', timeUnit: 'yearquarter' },
        y: {
          field: 'revenue',
          aggregate: 'sum',
          type: 'quantitative',
          title: 'Revenue',
          axis: { format: '$,.0f' },
        },
        color: { field: 'plan', type: 'nominal' },
      },
    },
  },
  {
    title: 'Horizontal bar',
    question: 'What are the most visited pages?',
    sql: `SELECT path AS page, count(*) AS visits
FROM page_views
GROUP BY page
ORDER BY visits DESC
LIMIT 6`,
    rows: [
      { page: '/pricing', visits: 8420 },
      { page: '/docs/getting-started', visits: 6115 },
      { page: '/blog/launch-week', visits: 3980 },
      { page: '/changelog', visits: 2204 },
      { page: '/customers', visits: 1310 },
      { page: '/careers', visits: 640 },
    ],
    spec: {
      mark: 'bar',
      encoding: {
        y: { field: 'page', type: 'nominal', sort: '-x', title: 'Page' },
        x: { field: 'visits', type: 'quantitative', title: 'Visits' },
      },
    },
  },
  {
    title: 'Stacked horizontal bar',
    question: 'Which teams get the most tickets, and are they solved?',
    sql: `SELECT team, status, count(*) AS tickets
FROM tickets
GROUP BY team, status`,
    rows: cross(
      ['Support', 'Billing', 'Platform and infrastructure', 'Mobile'],
      ['Open', 'Waiting', 'Solved'],
      (team, status, i, j) => ({
        team,
        status,
        tickets: Math.round((40 + j * 60) / (i + 1) + noise(i * 3 + j) * 20),
      })
    ),
    spec: {
      mark: 'bar',
      encoding: {
        y: { field: 'team', type: 'nominal', sort: '-x', title: 'Team' },
        x: { field: 'tickets', type: 'quantitative', title: 'Tickets' },
        color: { field: 'status', type: 'nominal', sort: null },
      },
    },
  },
  {
    title: 'Histogram',
    question: 'How long do queries take?',
    sql: `SELECT query_id, duration_ms
FROM query_log
WHERE started_at >= today()`,
    rows: Array.from({ length: 240 }, (_, index) => ({
      query_id: `q_${1000 + index}`,
      duration_ms: Math.round(
        40 + (noise(index) + noise(index + 500) + noise(index + 900)) * 150
      ),
    })),
    spec: {
      mark: 'bar',
      encoding: {
        x: {
          field: 'duration_ms',
          bin: { maxbins: 10 },
          title: 'Duration (ms)',
        },
        y: { aggregate: 'count', title: 'Queries' },
      },
    },
  },
  {
    title: 'Bars and a line, with a target',
    question: 'Did revenue pass its target, and what happened to margin?',
    sql: `SELECT date_trunc('month', paid_at) AS month,
       sum(amount) AS revenue,
       sum(amount - cost) / sum(amount) AS margin
FROM invoices
GROUP BY month
ORDER BY month`,
    rows: months.map((month, index) => ({
      month,
      revenue: Math.round(52_000 + index * 5_200 + noise(index) * 14_000),
      margin: Number(
        (0.21 + index * 0.009 + noise(index + 40) * 0.05).toFixed(3)
      ),
    })),
    spec: {
      encoding: { x: { field: 'month', type: 'temporal' } },
      layer: [
        {
          mark: 'bar',
          encoding: {
            y: {
              field: 'revenue',
              type: 'quantitative',
              title: 'Revenue',
              axis: { format: '$,.0f' },
            },
          },
        },
        {
          mark: 'line',
          encoding: {
            y: {
              field: 'margin',
              type: 'quantitative',
              title: 'Margin',
              axis: { format: '.0%' },
            },
          },
        },
        {
          mark: 'rule',
          encoding: { x: null, y: { datum: 90_000, title: 'Target' } },
        },
      ],
      resolve: { scale: { y: 'independent' } },
    },
  },
  {
    title: 'Pie',
    question: 'Where do customers come from?',
    sql: `SELECT region, count(*) AS customers
FROM customers
GROUP BY region`,
    rows: [
      { region: 'EMEA', customers: 412 },
      { region: 'Americas', customers: 655 },
      { region: 'APAC', customers: 238 },
    ],
    spec: {
      mark: 'arc',
      encoding: {
        theta: { field: 'customers', type: 'quantitative' },
        color: { field: 'region', type: 'nominal' },
      },
    },
  },
  {
    title: 'Donut',
    question: 'Which channels bring paid signups?',
    sql: `SELECT channel, count(*) AS signups
FROM users
WHERE plan <> 'Free'
GROUP BY channel`,
    rows: [
      { channel: 'Search', signups: 540 },
      { channel: 'Referral', signups: 310 },
      { channel: 'Social', signups: 145 },
      { channel: 'Email', signups: 205 },
    ],
    spec: {
      mark: { type: 'arc', innerRadius: 60 },
      encoding: {
        theta: { field: 'signups', type: 'quantitative' },
        color: { field: 'channel', type: 'nominal' },
      },
    },
  },
  {
    title: 'Heatmap',
    question: 'When is the API busiest?',
    sql: `SELECT date_trunc('hour', timestamp) AS hour,
       count(*) AS requests
FROM api_requests
WHERE timestamp >= '2026-03-02'
  AND timestamp < '2026-03-09'
GROUP BY hour
ORDER BY hour`,
    rows: Array.from({ length: 7 * 24 }, (_, index) => {
      const hour = index % 24;
      const isWeekend = index >= 5 * 24;
      const daylight = Math.max(0, Math.sin(((hour - 6) / 14) * Math.PI));
      return {
        hour: new Date(Date.UTC(2026, 2, 2, index))
          .toISOString()
          .slice(0, 19)
          .replace('T', ' '),
        requests: Math.round(
          60 + daylight * (isWeekend ? 260 : 900) + noise(index) * 90
        ),
      };
    }),
    spec: {
      mark: 'rect',
      encoding: {
        x: {
          field: 'hour',
          timeUnit: 'hours',
          type: 'ordinal',
          title: 'Hour (UTC)',
        },
        y: { field: 'hour', timeUnit: 'day', type: 'ordinal' },
        color: {
          field: 'requests',
          aggregate: 'sum',
          type: 'quantitative',
          title: 'Requests',
        },
      },
    },
  },
  {
    title: 'Scatter',
    question: 'Do bigger accounts query more?',
    sql: `SELECT a.name AS account, a.region, a.seats, count(*) AS queries
FROM accounts a
JOIN query_log q ON q.account_id = a.id
GROUP BY ALL`,
    rows: Array.from({ length: 80 }, (_, index) => {
      const seats = Math.round(3 + noise(index) ** 2 * 140);
      return {
        account: `Account ${index + 1}`,
        region: regions[index % 3]!,
        seats,
        queries: Math.round(seats * (14 + noise(index + 200) * 22) + 40),
      };
    }),
    spec: {
      mark: 'point',
      encoding: {
        x: { field: 'seats', type: 'quantitative', title: 'Seats' },
        y: { field: 'queries', type: 'quantitative', title: 'Queries' },
        color: { field: 'region', type: 'nominal' },
        tooltip: { field: 'account' },
      },
    },
  },
  {
    title: 'Declined: a spec the SDK cannot draw faithfully',
    question: 'What does an agent see when it asks for too much?',
    sql: `SELECT month, plan, signups
FROM monthly_signups`,
    rows: signups,
    spec: {
      transform: [{ filter: 'datum.signups > 100' }],
      mark: 'line',
      encoding: {
        x: { field: 'month', type: 'temporal' },
        y: {
          field: 'signups',
          type: 'quantitative',
          scale: { type: 'log' },
        },
        row: { field: 'plan' },
      },
    },
  },
];
