import type { VisualizationSpec } from '@altertable/data-app-visualization/spec';

/** SQL over the commerce data in `tests/fixtures/commerce-seed.ts`, each with a
 * spec for its result. Together they use every visualization and series type. */
export const visualizationQueries = {
  'daily-revenue': {
    statement: `
      SELECT date_trunc('day', ordered_at) AS day, sum(amount) AS revenue,
        avg(sum(amount)) OVER (ORDER BY date_trunc('day', ordered_at) ROWS 6 PRECEDING) AS weekly_average
      FROM demo.orders WHERE status = 'paid' GROUP BY 1 ORDER BY 1 DESC LIMIT 90`,
    spec: {
      type: 'chart',
      x: 'day',
      valueFormat: { kind: 'currency', currency: 'USD', compact: true },
      series: [
        { id: 'revenue', label: 'Revenue', value: 'revenue', mark: 'area' },
        {
          id: 'average',
          label: '7-day average',
          value: 'weekly_average',
          callouts: ['max', 'last'],
        },
      ],
    },
  },
  'orders-by-status': {
    statement: `
      SELECT CAST(date_trunc('week', ordered_at) AS DATE) AS week,
        count(*) FILTER (status = 'paid') AS paid,
        count(*) FILTER (status = 'pending') AS pending,
        count(*) FILTER (status = 'refunded') AS refunded
      FROM demo.orders GROUP BY 1 ORDER BY 1`,
    spec: {
      type: 'chart',
      x: 'week',
      series: [
        {
          id: 'paid',
          label: 'Paid',
          value: 'paid',
          mark: 'bar',
          stack: 'orders',
        },
        {
          id: 'pending',
          label: 'Pending',
          value: 'pending',
          mark: 'bar',
          stack: 'orders',
        },
        {
          id: 'refunded',
          label: 'Refunded',
          value: 'refunded',
          mark: 'bar',
          stack: 'orders',
        },
      ],
    },
  },
  'revenue-against-previous': {
    statement: `
      WITH daily AS (
        SELECT CAST(ordered_at AS DATE) AS day, sum(amount) AS revenue,
          count(*) FILTER (status = 'refunded') / count(*) AS refund_rate
        FROM demo.orders GROUP BY 1
      )
      SELECT day, revenue, refund_rate, lag(revenue, 28) OVER (ORDER BY day) AS previous_revenue,
        day = max(day) OVER () AS in_progress
      FROM daily QUALIFY day > max(day) OVER () - 28 ORDER BY day`,
    spec: {
      type: 'chart',
      x: 'day',
      comparisonLabel: 'Previous 28 days',
      references: [{ value: 5000, label: 'Daily goal' }],
      valueFormat: { kind: 'currency', currency: 'USD', compact: true },
      series: [
        {
          id: 'revenue',
          label: 'Revenue',
          value: 'revenue',
          previous: 'previous_revenue',
          partial: 'in_progress',
        },
        {
          id: 'refunds',
          label: 'Refund rate',
          value: 'refund_rate',
          mark: 'bar',
          axis: 'end',
          valueFormat: { kind: 'ratio' },
        },
      ],
    },
  },
  'revenue-by-country': {
    statement: `
      SELECT c.country, sum(o.amount) AS revenue
      FROM demo.orders o JOIN demo.customers c ON c.id = o.customer_id
      WHERE o.status = 'paid' GROUP BY 1 ORDER BY 2 DESC`,
    spec: {
      type: 'pie',
      id: 'country',
      label: 'country',
      value: 'revenue',
      unit: 'revenue',
      valueFormat: { kind: 'currency', currency: 'USD', compact: true },
    },
  },
  'units-by-category': {
    statement: `
      SELECT p.category, sum(i.quantity) AS units
      FROM demo.order_items i JOIN demo.products p ON p.id = i.product_id
      GROUP BY 1 ORDER BY 2 DESC`,
    spec: {
      type: 'breakdown',
      id: 'category',
      label: 'category',
      value: 'units',
      total: 12000,
      unit: 'units',
      remainderLabel: 'Left to goal',
    },
  },
  'top-products': {
    statement: `
      SELECT p.name AS product,
        sum(i.quantity) FILTER (o.ordered_at >= recent.start) AS units,
        sum(i.quantity) FILTER (o.ordered_at < recent.start) AS previous_units
      FROM demo.order_items i
      JOIN demo.orders o ON o.id = i.order_id
      JOIN demo.products p ON p.id = i.product_id,
      (SELECT max(ordered_at) - INTERVAL 30 DAY AS start FROM demo.orders) recent
      WHERE o.ordered_at >= recent.start - INTERVAL 30 DAY
      GROUP BY 1 ORDER BY 2 DESC, 1`,
    spec: {
      type: 'ranked-list',
      id: 'product',
      label: 'product',
      value: 'units',
      previous: 'previous_units',
      favorableDirection: 'up',
      headings: { label: 'Product', value: 'Units sold' },
    },
  },
  'customer-first-orders': {
    statement: `
      SELECT c.name, c.country, min(o.ordered_at) AS first_order
      FROM demo.customers c JOIN demo.orders o ON o.customer_id = c.id
      GROUP BY 1, 2`,
    spec: {
      type: 'beeswarm',
      label: 'name',
      x: 'first_order',
      xLabel: 'First order',
      group: 'country',
      unit: { one: 'customer', other: 'customers' },
    },
  },
  'customer-value': {
    statement: `
      SELECT c.name, count(*) AS orders, sum(o.amount) AS spend
      FROM demo.customers c JOIN demo.orders o ON o.customer_id = c.id
      GROUP BY 1`,
    spec: {
      type: 'scatter',
      id: 'name',
      label: 'name',
      x: 'orders',
      y: 'spend',
      xLabel: 'Purchases',
      yLabel: 'Spend',
      xUnit: 'orders',
      yUnit: 'USD',
    },
  },
  'orders-by-hour': {
    statement: `
      SELECT dayname(ordered_at) AS weekday, strftime(ordered_at, '%H:00') AS hour,
        count(*) AS orders
      FROM demo.orders GROUP BY 1, 2, isodow(ordered_at) ORDER BY isodow(ordered_at), 2`,
    spec: {
      type: 'heatmap',
      x: 'hour',
      y: 'weekday',
      value: 'orders',
      valueLabel: 'Orders',
    },
  },
  'purchase-funnel': {
    statement: `
      WITH customer AS (
        SELECT c.id, count(o.id) AS orders, coalesce(sum(o.amount), 0) AS spend
        FROM demo.customers c LEFT JOIN demo.orders o ON o.customer_id = c.id
        GROUP BY 1
      )
      SELECT unnest(['Signed up', 'Ordered', 'Ordered 20 times', 'Ordered 30 times']) AS step,
        unnest([count(*), count(*) FILTER (orders > 0), count(*) FILTER (orders >= 20),
          count(*) FILTER (orders >= 30)]) AS customers
      FROM customer`,
    spec: {
      type: 'funnel',
      id: 'step',
      value: 'customers',
      unit: 'customers',
    },
  },
  'loyalty-flow': {
    statement: `
      WITH customer AS (
        SELECT customer_id, count(*) AS orders FROM demo.orders GROUP BY 1
      )
      SELECT CAST(goal AS VARCHAR) AS id, goal || '+ orders' AS step,
        count(*) FILTER (orders >= goal) AS customers
      FROM customer, (VALUES (1), (25), (50), (100)) goals(goal)
      GROUP BY goal ORDER BY goal`,
    spec: {
      type: 'funnel-flow',
      id: 'id',
      label: 'step',
      value: 'customers',
      unit: 'customers',
    },
  },
  'revenue-by-category': {
    statement: `
      SELECT CAST(date_trunc('week', o.ordered_at) AS DATE) AS week, p.category,
        sum(i.quantity * i.unit_price) AS revenue
      FROM demo.orders o
      JOIN demo.order_items i ON i.order_id = o.id
      JOIN demo.products p ON p.id = i.product_id
      GROUP BY 1, 2 ORDER BY 1, 2`,
    spec: {
      type: 'chart',
      x: 'week',
      yLabel: 'Revenue',
      valueFormat: { kind: 'currency', currency: 'USD', compact: true },
      series: {
        group: 'category',
        value: 'revenue',
        mark: 'bar',
        stack: 'categories',
      },
    },
  },
  'recent-orders': {
    statement: `
      SELECT o.id, c.name AS customer, o.status, o.amount, o.ordered_at
      FROM demo.orders o JOIN demo.customers c ON c.id = o.customer_id
      ORDER BY o.ordered_at DESC, o.id LIMIT 8`,
    spec: {
      type: 'table',
      id: 'id',
      columns: [
        { id: 'customer', label: 'Customer', value: 'customer' },
        { id: 'status', label: 'Status', value: 'status', category: true },
        {
          id: 'amount',
          label: 'Amount',
          type: 'number',
          value: 'amount',
          valueFormat: { kind: 'currency', currency: 'USD' },
          bar: true,
          total: 'sum',
        },
        {
          id: 'ordered',
          label: 'Ordered',
          type: 'datetime',
          value: 'ordered_at',
        },
      ],
    },
  },
  'weekly-retention': {
    statement: `
      WITH first_order AS (
        SELECT customer_id, min(ordered_at) AS started FROM demo.orders GROUP BY 1
      ), cohort AS (
        SELECT c.id AS member, c.country, f.started, count(*) OVER (PARTITION BY c.country) AS size
        FROM demo.customers c JOIN first_order f ON f.customer_id = c.id
        WHERE c.country IN ('US', 'FR')
      )
      SELECT country, any_value(size) AS customers,
        date_diff('day', started, ordered_at) // 7 AS week,
        count(DISTINCT member) AS retained,
        count(DISTINCT member) / any_value(size) AS rate
      FROM cohort JOIN demo.orders ON customer_id = member
      GROUP BY 1, 3 HAVING week < 12 ORDER BY 1, 3`,
    spec: {
      type: 'retention',
      group: 'country',
      cohortSize: 'customers',
      offset: 'week',
      rate: 'rate',
      retained: 'retained',
      unit: 'customers',
    },
  },
  'category-journeys': {
    statement: `
      WITH purchase AS (
        SELECT o.customer_id, p.category, o.ordered_at
        FROM demo.orders o
        JOIN demo.order_items i ON i.order_id = o.id
        JOIN demo.products p ON p.id = i.product_id
        QUALIFY row_number() OVER (PARTITION BY o.id ORDER BY i.product_id) = 1
      ), journey AS (
        SELECT customer_id, list(category ORDER BY ordered_at)[1:3] AS path
        FROM purchase GROUP BY 1
      )
      SELECT path, count(*) AS customers FROM journey GROUP BY 1 ORDER BY 2 DESC`,
    spec: {
      type: 'journey',
      path: 'path',
      count: 'customers',
      unit: 'customers',
    },
  },
  'order-value-ranges': {
    statement: `
      SELECT 'range' AS layer, status, 'Middle half of orders' AS reading,
        quantile_cont(amount / largest, 0.25) AS low,
        quantile_cont(amount / largest, 0.75) AS high
      FROM (SELECT *, max(amount) OVER () AS largest FROM demo.orders)
      GROUP BY ALL ORDER BY status`,
    spec: {
      type: 'plot',
      layer: 'layer',
      label: 'status',
      reading: 'reading',
      x: 'status',
      y: 'high',
      y2: 'low',
      views: [
        {
          column: 0,
          row: 0,
          x: { scale: 'band', domain: ['paid', 'pending', 'refunded'] },
          y: {
            scale: 'linear',
            domain: [0, 1],
            label: 'Share of the largest order',
          },
          layers: [{ id: 'range', mark: 'bar' }],
        },
      ],
    },
  },
} satisfies Record<string, { statement: string; spec: VisualizationSpec }>;
