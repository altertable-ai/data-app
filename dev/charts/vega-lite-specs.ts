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

const deals = Array.from({ length: 70 }, (_, index) => ({
  opened_at: new Date(Date.UTC(2026, 0, 3 + Math.round(noise(index) * 170)))
    .toISOString()
    .slice(0, 10),
  days_to_close: Math.round(8 + noise(index + 300) * 80),
  amount: Math.round(2_000 + noise(index + 600) ** 3 * 90_000),
  region: regions[index % 3] ?? '',
  stage: index % 4 ? 'Won' : 'Lost',
}));
const queryTimes = Array.from({ length: 150 }, (_, index) => {
  const place = index % 3;
  const wobble = noise(index) + noise(index + 500) + noise(index + 900);
  return {
    warehouse: ['small', 'medium', 'large'][place] ?? '',
    duration_ms: Math.round(
      (620 - place * 160) * (0.35 + wobble / 2.3) + (index % 37 ? 0 : 700)
    ),
  };
});
const usage = Array.from({ length: 80 }, (_, index) => {
  const seats = Math.round(3 + noise(index) ** 2 * 140);
  return {
    account: `Account ${index + 1}`,
    region: regions[index % 3] ?? '',
    seats,
    queries: Math.round(seats * (14 + noise(index + 200) * 22) + 40),
    spend: Math.round(seats * (30 + noise(index + 400) * 25) + 200),
  };
});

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
    title: 'Scatter with color, size, and shape',
    question: 'Which deals close quickly, and in which region?',
    sql: `SELECT opened_at, days_to_close, amount, region, stage
FROM deals`,
    rows: deals,
    spec: {
      mark: 'point',
      encoding: {
        x: { field: 'opened_at', type: 'temporal' },
        y: {
          field: 'days_to_close',
          type: 'quantitative',
          title: 'Days to close',
        },
        color: { field: 'region', type: 'nominal' },
        shape: { field: 'stage', type: 'nominal', title: 'Stage' },
        size: {
          field: 'amount',
          type: 'quantitative',
          title: 'Amount',
          legend: { format: '$,.0s' },
        },
      },
    },
  },
  {
    title: 'Small multiples',
    question: 'Does every region grow the same way?',
    sql: `SELECT month, region, plan, signups
FROM monthly_signups`,
    rows: cross(months, regions, (month, region, i, j) =>
      plans.map((plan, k) => ({
        month,
        region,
        plan,
        signups: Math.round(
          (300 - k * 80) * (1 + i * (0.09 - j * 0.04)) +
            noise(i * 9 + j * 3 + k) * 60
        ),
      }))
    ).flat(),
    spec: {
      mark: 'line',
      encoding: {
        x: { field: 'month', type: 'temporal' },
        y: { field: 'signups', type: 'quantitative', title: 'Signups' },
        color: { field: 'plan', type: 'nominal' },
        facet: { field: 'region', type: 'nominal', columns: 3 },
      },
    },
  },
  {
    title: 'Bars stacked to 100%',
    question: 'How does the plan mix differ by region?',
    sql: `SELECT region, plan, accounts
FROM accounts_by_region`,
    rows: cross(regions, plans, (region, plan, i, j) => ({
      region,
      plan,
      accounts: Math.round(120 + noise(i * 3 + j) * 400),
    })),
    spec: {
      mark: 'bar',
      encoding: {
        y: { field: 'region', type: 'nominal' },
        x: {
          field: 'accounts',
          type: 'quantitative',
          stack: 'normalize',
          title: 'Share of accounts',
        },
        color: { field: 'plan', type: 'nominal' },
      },
    },
  },
  {
    title: 'Box plot',
    question: 'How do query times spread for each warehouse?',
    sql: `SELECT warehouse, duration_ms
FROM query_log`,
    rows: queryTimes,
    spec: {
      mark: 'boxplot',
      encoding: {
        x: { field: 'warehouse', type: 'nominal' },
        y: {
          field: 'duration_ms',
          type: 'quantitative',
          title: 'Duration (ms)',
        },
      },
    },
  },
  {
    title: 'Mean with its spread, over every row',
    question: 'Are the warehouses really different?',
    sql: `SELECT warehouse, duration_ms
FROM query_log`,
    rows: queryTimes,
    spec: {
      encoding: { y: { field: 'warehouse', type: 'nominal' } },
      layer: [
        {
          mark: 'tick',
          encoding: {
            x: {
              field: 'duration_ms',
              type: 'quantitative',
              title: 'Duration (ms)',
            },
            opacity: { value: 0.3 },
          },
        },
        {
          mark: { type: 'errorbar', extent: 'stdev', color: 'black' },
          encoding: { x: { field: 'duration_ms', type: 'quantitative' } },
        },
        {
          mark: { type: 'point', color: 'black' },
          encoding: {
            x: {
              field: 'duration_ms',
              aggregate: 'mean',
              type: 'quantitative',
            },
          },
        },
      ],
    },
  },
  {
    title: 'Points with a trend line',
    question: 'What does one more seat add?',
    sql: `SELECT account, seats, queries
FROM account_usage`,
    rows: usage,
    spec: {
      encoding: {
        x: { field: 'seats', type: 'quantitative', title: 'Seats' },
        y: { field: 'queries', type: 'quantitative', title: 'Queries' },
      },
      layer: [
        { mark: 'point', encoding: { tooltip: { field: 'account' } } },
        {
          transform: [{ regression: 'queries', on: 'seats' }],
          mark: { type: 'line', color: 'firebrick' },
        },
      ],
    },
  },
  {
    title: 'Labeled bars, computed in the spec',
    question: 'Which regions beat the average?',
    sql: `SELECT month, region, revenue
FROM monthly_revenue`,
    rows: cross(
      months,
      [...regions, 'LATAM', 'Nordics'],
      (month, region, i, j) => ({
        month,
        region,
        revenue: Math.round(9000 - j * 1400 + noise(i * 5 + j) * 5000),
      })
    ),
    spec: {
      transform: [
        {
          aggregate: [{ op: 'sum', field: 'revenue', as: 'total' }],
          groupby: ['region'],
        },
        { joinaggregate: [{ op: 'mean', field: 'total', as: 'average' }] },
      ],
      encoding: {
        y: { field: 'region', type: 'nominal', sort: '-x' },
        x: {
          field: 'total',
          type: 'quantitative',
          title: 'Revenue',
          axis: { format: '$~s' },
        },
      },
      layer: [
        {
          mark: 'bar',
          encoding: {
            color: {
              condition: {
                test: 'datum.total > datum.average',
                value: '#2f855a',
              },
              value: '#a0aec0',
            },
          },
        },
        {
          mark: { type: 'text', align: 'left', dx: 4 },
          encoding: {
            text: { field: 'total', type: 'quantitative', format: '$,.3s' },
          },
        },
      ],
    },
  },
  {
    title: 'Range band with an average',
    question: 'How wide was the daily temperature range?',
    sql: `SELECT day, low, high, mean
FROM daily_temperature`,
    rows: Array.from({ length: 60 }, (_, index) => {
      const mean = 8 + Math.sin(index / 9) * 6 + noise(index) * 3;
      return {
        day: new Date(Date.UTC(2026, 2, 1 + index)).toISOString().slice(0, 10),
        low: Number((mean - 3 - noise(index + 90) * 3).toFixed(1)),
        high: Number((mean + 3 + noise(index + 40) * 4).toFixed(1)),
        mean: Number(mean.toFixed(1)),
      };
    }),
    spec: {
      encoding: { x: { field: 'day', type: 'temporal' } },
      layer: [
        {
          mark: 'area',
          encoding: {
            y: {
              field: 'low',
              type: 'quantitative',
              title: 'Temperature (°C)',
            },
            y2: { field: 'high' },
          },
        },
        {
          mark: 'line',
          encoding: { y: { field: 'mean', type: 'quantitative' } },
        },
      ],
    },
  },
  {
    title: 'Timeline',
    question: 'What overlapped during the migration?',
    sql: `SELECT task, team, started_at, ended_at
FROM project_tasks
ORDER BY started_at`,
    rows: [
      ['Inventory', 'Data', '2026-02-02', '2026-02-13'],
      ['Schema design', 'Data', '2026-02-09', '2026-02-27'],
      ['Backfill', 'Platform', '2026-02-23', '2026-03-20'],
      ['Dual writes', 'Platform', '2026-03-02', '2026-04-03'],
      ['Dashboards', 'Analytics', '2026-03-16', '2026-04-10'],
      ['Cutover', 'Platform', '2026-04-06', '2026-04-10'],
    ].map(([task = '', team = '', started_at = '', ended_at = '']) => ({
      task,
      team,
      started_at,
      ended_at,
    })),
    spec: {
      mark: 'bar',
      encoding: {
        y: { field: 'task', type: 'nominal', sort: null },
        x: { field: 'started_at', type: 'temporal' },
        x2: { field: 'ended_at' },
        color: { field: 'team', type: 'nominal' },
      },
    },
  },
  {
    title: 'Views side by side',
    question: 'What do slow queries have in common?',
    sql: `SELECT account, seats, queries
FROM account_usage`,
    rows: usage,
    spec: {
      hconcat: [
        {
          title: 'Usage by account size',
          mark: 'rect',
          encoding: {
            x: { field: 'seats', bin: { maxbins: 12 }, title: 'Seats' },
            y: { field: 'queries', bin: { maxbins: 8 }, title: 'Queries' },
            color: { aggregate: 'count', title: 'Accounts' },
          },
        },
        {
          title: 'Accounts by size',
          mark: 'bar',
          encoding: {
            x: { field: 'seats', bin: true, title: 'Seats' },
            y: { aggregate: 'count', title: 'Accounts' },
          },
        },
      ],
    },
  },
  {
    title: 'Logarithmic axis',
    question: 'How does latency grow with the rows scanned?',
    sql: `SELECT rows_scanned, duration_ms, warehouse
FROM query_log`,
    rows: Array.from({ length: 90 }, (_, index) => {
      const scanned = Math.round(10 ** (2 + noise(index) * 6));
      return {
        rows_scanned: scanned,
        duration_ms: Math.round(
          4 * scanned ** 0.42 * (0.6 + noise(index + 50))
        ),
        warehouse: ['small', 'medium', 'large'][index % 3] ?? '',
      };
    }),
    spec: {
      mark: 'circle',
      encoding: {
        x: {
          field: 'rows_scanned',
          type: 'quantitative',
          scale: { type: 'log' },
          title: 'Rows scanned',
        },
        y: {
          field: 'duration_ms',
          type: 'quantitative',
          scale: { type: 'log' },
          title: 'Duration (ms)',
        },
        color: { field: 'warehouse', sort: ['small', 'medium', 'large'] },
      },
    },
  },
  {
    title: 'Scatter matrix from a repeat',
    question: 'Which account measures move together?',
    sql: `SELECT account, region, seats, queries, spend
FROM account_usage`,
    rows: usage,
    spec: {
      repeat: { row: ['queries', 'spend'], column: ['seats', 'queries'] },
      spec: {
        mark: 'point',
        encoding: {
          x: { field: { repeat: 'column' }, type: 'quantitative' },
          y: { field: { repeat: 'row' }, type: 'quantitative' },
          color: { field: 'region', type: 'nominal' },
        },
      },
    },
  },
  {
    title: 'Density of a distribution',
    question: 'What does a typical query time look like?',
    sql: `SELECT warehouse, duration_ms
FROM query_log`,
    rows: queryTimes,
    spec: {
      transform: [{ density: 'duration_ms', groupby: ['warehouse'] }],
      mark: 'area',
      encoding: {
        x: { field: 'value', type: 'quantitative', title: 'Duration (ms)' },
        y: { field: 'density', type: 'quantitative', stack: null },
        color: { field: 'warehouse', type: 'nominal' },
      },
    },
  },
  {
    title: 'Labeled arcs sized by a second measure',
    question: 'Which channels bring many signups, and which bring good ones?',
    sql: `SELECT channel, signups, conversion
FROM channels`,
    rows: [
      { channel: 'Search', signups: 420, conversion: 0.12 },
      { channel: 'Referral', signups: 260, conversion: 0.21 },
      { channel: 'Social', signups: 190, conversion: 0.06 },
      { channel: 'Direct', signups: 130, conversion: 0.16 },
    ],
    spec: {
      encoding: {
        theta: { field: 'signups', type: 'quantitative', stack: true },
        color: { field: 'channel', type: 'nominal', legend: null },
      },
      layer: [
        {
          mark: 'arc',
          encoding: {
            radius: {
              field: 'conversion',
              type: 'quantitative',
              scale: { type: 'sqrt', zero: true },
            },
          },
        },
        {
          mark: 'text',
          encoding: { text: { field: 'channel' }, color: { value: 'black' } },
        },
      ],
    },
  },
  {
    title: 'Declined: a map that readers select on',
    question: 'What does an agent see when it asks for too much?',
    sql: `SELECT city, lat, lon, signups
FROM signups_by_city`,
    rows: [{ city: 'Paris', lat: 48.86, lon: 2.35, signups: 120 }],
    spec: {
      projection: { type: 'mercator' },
      params: [{ name: 'brush', select: 'interval' }],
      mark: 'circle',
      encoding: {
        longitude: { field: 'lon', type: 'quantitative' },
        latitude: { field: 'lat', type: 'quantitative' },
        size: { field: 'signups', type: 'quantitative' },
      },
    },
  },
];
