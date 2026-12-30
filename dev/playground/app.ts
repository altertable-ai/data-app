import { defineDataApp } from '@altertable/data-app';

export const dataApp = defineDataApp({
  title: 'Orders',
  description:
    'Explore revenue, orders, and products across countries and reporting periods.',
  scope: { organization: 'demo', environment: 'sample' },
  appearance: { theme: 'system' },
  queries: {
    orderTotals: {
      maxAge: '1h',
      projections: {
        order_count: { type: 'number' },
        revenue: { type: 'number' },
        order_value: { type: 'number' },
        refunds: { type: 'number' },
        order_count_before: { type: 'number' },
        revenue_before: { type: 'number' },
        order_value_before: { type: 'number' },
        refunds_before: { type: 'number' },
      },
      statement: `
WITH scoped AS (
  SELECT o.amount, o.status, o.campaign, c.country,
    o.ordered_at >= CAST($window_from AS TIMESTAMP) AND o.ordered_at < CAST($window_to AS TIMESTAMP) AS selected,
    coalesce(o.ordered_at >= CAST($before_from AS TIMESTAMP) AND o.ordered_at < CAST($before_to AS TIMESTAMP), false) AS earlier
  FROM demo.orders o JOIN demo.customers c ON c.id = o.customer_id
  WHERE ($countryMode = 'all' OR CASE WHEN $countryMode = 'include' THEN c.country IS NOT DISTINCT FROM $country ELSE c.country IS DISTINCT FROM $country END)
    AND ($campaignMode = 'all' OR CASE WHEN $campaignMode = 'include' THEN o.campaign IS NOT DISTINCT FROM $campaign ELSE o.campaign IS DISTINCT FROM $campaign END)
)
SELECT
  count(*) FILTER (WHERE selected) AS order_count,
  CAST(coalesce(sum(amount) FILTER (WHERE selected AND status = 'paid'), 0) AS DOUBLE) AS revenue,
  CAST(coalesce(sum(amount) FILTER (WHERE selected), 0) AS DOUBLE) AS order_value,
  CAST(coalesce(sum(amount) FILTER (WHERE selected AND status = 'refunded'), 0) AS DOUBLE) AS refunds,
  count(*) FILTER (WHERE earlier) AS order_count_before,
  CAST(coalesce(sum(amount) FILTER (WHERE earlier AND status = 'paid'), 0) AS DOUBLE) AS revenue_before,
  CAST(coalesce(sum(amount) FILTER (WHERE earlier), 0) AS DOUBLE) AS order_value_before,
  CAST(coalesce(sum(amount) FILTER (WHERE earlier AND status = 'refunded'), 0) AS DOUBLE) AS refunds_before
FROM scoped`,
      params: {
        window_from: { type: 'string' },
        window_to: { type: 'string' },
        before_from: { type: 'string', nullable: true, defaultValue: null },
        before_to: { type: 'string', nullable: true, defaultValue: null },
        countryMode: { type: 'string', defaultValue: 'all' },
        country: { type: 'string', nullable: true, defaultValue: null },
        campaignMode: { type: 'string', defaultValue: 'all' },
        campaign: { type: 'string', nullable: true, defaultValue: null },
      },
    },
    ordersByCountry: {
      maxAge: '1h',
      projections: {
        country: { type: 'string' },
        order_count: { type: 'number' },
        revenue: { type: 'number' },
        order_value: { type: 'number' },
        refunds: { type: 'number' },
        order_count_before: { type: 'number' },
        revenue_before: { type: 'number' },
        order_value_before: { type: 'number' },
        refunds_before: { type: 'number' },
      },
      statement: `
WITH scoped AS (
  SELECT o.amount, o.status, o.campaign, c.country,
    o.ordered_at >= CAST($window_from AS TIMESTAMP) AND o.ordered_at < CAST($window_to AS TIMESTAMP) AS selected,
    coalesce(o.ordered_at >= CAST($before_from AS TIMESTAMP) AND o.ordered_at < CAST($before_to AS TIMESTAMP), false) AS earlier
  FROM demo.orders o JOIN demo.customers c ON c.id = o.customer_id
  WHERE ($countryMode = 'all' OR CASE WHEN $countryMode = 'include' THEN c.country IS NOT DISTINCT FROM $country ELSE c.country IS DISTINCT FROM $country END)
    AND ($campaignMode = 'all' OR CASE WHEN $campaignMode = 'include' THEN o.campaign IS NOT DISTINCT FROM $campaign ELSE o.campaign IS DISTINCT FROM $campaign END)
)
SELECT c.country,
  count(*) FILTER (WHERE selected) AS order_count,
  CAST(coalesce(sum(amount) FILTER (WHERE selected AND status = 'paid'), 0) AS DOUBLE) AS revenue,
  CAST(coalesce(sum(amount) FILTER (WHERE selected), 0) AS DOUBLE) AS order_value,
  CAST(coalesce(sum(amount) FILTER (WHERE selected AND status = 'refunded'), 0) AS DOUBLE) AS refunds,
  count(*) FILTER (WHERE earlier) AS order_count_before,
  CAST(coalesce(sum(amount) FILTER (WHERE earlier AND status = 'paid'), 0) AS DOUBLE) AS revenue_before,
  CAST(coalesce(sum(amount) FILTER (WHERE earlier), 0) AS DOUBLE) AS order_value_before,
  CAST(coalesce(sum(amount) FILTER (WHERE earlier AND status = 'refunded'), 0) AS DOUBLE) AS refunds_before
FROM (SELECT DISTINCT country FROM demo.customers) c LEFT JOIN scoped s ON s.country = c.country
WHERE ($countryMode = 'all' OR CASE WHEN $countryMode = 'include' THEN c.country IS NOT DISTINCT FROM $country ELSE c.country IS DISTINCT FROM $country END)
GROUP BY c.country ORDER BY revenue DESC, c.country`,
      params: {
        window_from: { type: 'string' },
        window_to: { type: 'string' },
        before_from: { type: 'string', nullable: true, defaultValue: null },
        before_to: { type: 'string', nullable: true, defaultValue: null },
        countryMode: { type: 'string', defaultValue: 'all' },
        country: { type: 'string', nullable: true, defaultValue: null },
        campaignMode: { type: 'string', defaultValue: 'all' },
        campaign: { type: 'string', nullable: true, defaultValue: null },
      },
    },
    ordersByCampaign: {
      maxAge: '1h',
      projections: {
        campaign: { type: 'string' },
        order_count: { type: 'number' },
        revenue: { type: 'number' },
        order_value: { type: 'number' },
        refunds: { type: 'number' },
        order_count_before: { type: 'number' },
        revenue_before: { type: 'number' },
        order_value_before: { type: 'number' },
        refunds_before: { type: 'number' },
      },
      statement: `
WITH scoped AS (
  SELECT o.amount, o.status, o.campaign, c.country,
    o.ordered_at >= CAST($window_from AS TIMESTAMP) AND o.ordered_at < CAST($window_to AS TIMESTAMP) AS selected,
    coalesce(o.ordered_at >= CAST($before_from AS TIMESTAMP) AND o.ordered_at < CAST($before_to AS TIMESTAMP), false) AS earlier
  FROM demo.orders o JOIN demo.customers c ON c.id = o.customer_id
  WHERE ($countryMode = 'all' OR CASE WHEN $countryMode = 'include' THEN c.country IS NOT DISTINCT FROM $country ELSE c.country IS DISTINCT FROM $country END)
    AND ($campaignMode = 'all' OR CASE WHEN $campaignMode = 'include' THEN o.campaign IS NOT DISTINCT FROM $campaign ELSE o.campaign IS DISTINCT FROM $campaign END)
)
SELECT campaign,
  count(*) FILTER (WHERE selected) AS order_count,
  CAST(coalesce(sum(amount) FILTER (WHERE selected AND status = 'paid'), 0) AS DOUBLE) AS revenue,
  CAST(coalesce(sum(amount) FILTER (WHERE selected), 0) AS DOUBLE) AS order_value,
  CAST(coalesce(sum(amount) FILTER (WHERE selected AND status = 'refunded'), 0) AS DOUBLE) AS refunds,
  count(*) FILTER (WHERE earlier) AS order_count_before,
  CAST(coalesce(sum(amount) FILTER (WHERE earlier AND status = 'paid'), 0) AS DOUBLE) AS revenue_before,
  CAST(coalesce(sum(amount) FILTER (WHERE earlier), 0) AS DOUBLE) AS order_value_before,
  CAST(coalesce(sum(amount) FILTER (WHERE earlier AND status = 'refunded'), 0) AS DOUBLE) AS refunds_before
FROM scoped WHERE selected OR earlier
GROUP BY campaign ORDER BY order_count DESC, campaign`,
      params: {
        window_from: { type: 'string' },
        window_to: { type: 'string' },
        before_from: { type: 'string', nullable: true, defaultValue: null },
        before_to: { type: 'string', nullable: true, defaultValue: null },
        countryMode: { type: 'string', defaultValue: 'all' },
        country: { type: 'string', nullable: true, defaultValue: null },
        campaignMode: { type: 'string', defaultValue: 'all' },
        campaign: { type: 'string', nullable: true, defaultValue: null },
      },
    },
    ordersByValue: {
      maxAge: '1h',
      projections: {
        band: { type: 'string' },
        order_count: { type: 'number' },
        revenue: { type: 'number' },
        order_value: { type: 'number' },
        refunds: { type: 'number' },
        order_count_before: { type: 'number' },
        revenue_before: { type: 'number' },
        order_value_before: { type: 'number' },
        refunds_before: { type: 'number' },
      },
      statement: `
WITH scoped AS (
  SELECT o.amount, o.status, o.campaign, c.country,
    o.ordered_at >= CAST($window_from AS TIMESTAMP) AND o.ordered_at < CAST($window_to AS TIMESTAMP) AS selected,
    coalesce(o.ordered_at >= CAST($before_from AS TIMESTAMP) AND o.ordered_at < CAST($before_to AS TIMESTAMP), false) AS earlier
  FROM demo.orders o JOIN demo.customers c ON c.id = o.customer_id
  WHERE ($countryMode = 'all' OR CASE WHEN $countryMode = 'include' THEN c.country IS NOT DISTINCT FROM $country ELSE c.country IS DISTINCT FROM $country END)
    AND ($campaignMode = 'all' OR CASE WHEN $campaignMode = 'include' THEN o.campaign IS NOT DISTINCT FROM $campaign ELSE o.campaign IS DISTINCT FROM $campaign END)
)
SELECT CASE WHEN amount < 100 THEN 'Under $100' WHEN amount < 250 THEN '$100–250'
  WHEN amount < 500 THEN '$250–500' ELSE '$500 and over' END AS band,
  count(*) FILTER (WHERE selected) AS order_count,
  CAST(coalesce(sum(amount) FILTER (WHERE selected AND status = 'paid'), 0) AS DOUBLE) AS revenue,
  CAST(coalesce(sum(amount) FILTER (WHERE selected), 0) AS DOUBLE) AS order_value,
  CAST(coalesce(sum(amount) FILTER (WHERE selected AND status = 'refunded'), 0) AS DOUBLE) AS refunds,
  count(*) FILTER (WHERE earlier) AS order_count_before,
  CAST(coalesce(sum(amount) FILTER (WHERE earlier AND status = 'paid'), 0) AS DOUBLE) AS revenue_before,
  CAST(coalesce(sum(amount) FILTER (WHERE earlier), 0) AS DOUBLE) AS order_value_before,
  CAST(coalesce(sum(amount) FILTER (WHERE earlier AND status = 'refunded'), 0) AS DOUBLE) AS refunds_before
FROM scoped WHERE selected OR earlier
GROUP BY band ORDER BY min(amount)`,
      params: {
        window_from: { type: 'string' },
        window_to: { type: 'string' },
        before_from: { type: 'string', nullable: true, defaultValue: null },
        before_to: { type: 'string', nullable: true, defaultValue: null },
        countryMode: { type: 'string', defaultValue: 'all' },
        country: { type: 'string', nullable: true, defaultValue: null },
        campaignMode: { type: 'string', defaultValue: 'all' },
        campaign: { type: 'string', nullable: true, defaultValue: null },
      },
    },
    ordersByDay: {
      maxAge: '1h',
      projections: {
        day: { type: 'string' },
        order_count: { type: 'number' },
        revenue: { type: 'number' },
        order_value: { type: 'number' },
        refunds: { type: 'number' },
      },
      statement: `
SELECT CAST(g.day AS DATE) AS day, count(o.id) AS order_count,
  CAST(coalesce(sum(o.amount) FILTER (WHERE o.status = 'paid'), 0) AS DOUBLE) AS revenue,
  CAST(coalesce(sum(o.amount), 0) AS DOUBLE) AS order_value,
  CAST(coalesce(sum(o.amount) FILTER (WHERE o.status = 'refunded'), 0) AS DOUBLE) AS refunds
FROM generate_series(CAST($window_from AS DATE), CAST(CAST($window_to AS TIMESTAMP) - INTERVAL 1 MICROSECOND AS DATE), INTERVAL 1 DAY) g(day)
LEFT JOIN (
  SELECT o.id, o.ordered_at, o.amount, o.status FROM demo.orders o JOIN demo.customers c ON c.id = o.customer_id
  WHERE o.ordered_at >= CAST($window_from AS TIMESTAMP) AND o.ordered_at < CAST($window_to AS TIMESTAMP)
    AND ($countryMode = 'all' OR CASE WHEN $countryMode = 'include' THEN c.country IS NOT DISTINCT FROM $country ELSE c.country IS DISTINCT FROM $country END)
    AND ($campaignMode = 'all' OR CASE WHEN $campaignMode = 'include' THEN o.campaign IS NOT DISTINCT FROM $campaign ELSE o.campaign IS DISTINCT FROM $campaign END)
) o ON CAST(o.ordered_at AS DATE) = CAST(g.day AS DATE)
GROUP BY 1 ORDER BY 1`,
      params: {
        window_from: { type: 'string' },
        window_to: { type: 'string' },
        countryMode: { type: 'string', defaultValue: 'all' },
        country: { type: 'string', nullable: true, defaultValue: null },
        campaignMode: { type: 'string', defaultValue: 'all' },
        campaign: { type: 'string', nullable: true, defaultValue: null },
      },
    },
    orders: {
      maxAge: '1h',
      projections: {
        id: { type: 'number' },
        customer: { type: 'string' },
        country: { type: 'string' },
        day: { type: 'string' },
        status: { type: 'string' },
        campaign: { type: 'string' },
        amount: { type: 'number' },
      },
      statement: `
SELECT o.id, c.name AS customer, c.country, CAST(o.ordered_at AS DATE) AS day,
  o.status, o.campaign, CAST(o.amount AS DOUBLE) AS amount
FROM demo.orders o JOIN demo.customers c ON c.id = o.customer_id
WHERE o.ordered_at >= CAST($window_from AS TIMESTAMP) AND o.ordered_at < CAST($window_to AS TIMESTAMP)
  AND ($countryMode = 'all' OR CASE WHEN $countryMode = 'include' THEN c.country IS NOT DISTINCT FROM $country ELSE c.country IS DISTINCT FROM $country END)
  AND ($campaignMode = 'all' OR CASE WHEN $campaignMode = 'include' THEN o.campaign IS NOT DISTINCT FROM $campaign ELSE o.campaign IS DISTINCT FROM $campaign END)
ORDER BY o.ordered_at DESC, o.id DESC LIMIT 100`,
      params: {
        window_from: { type: 'string' },
        window_to: { type: 'string' },
        countryMode: { type: 'string', defaultValue: 'all' },
        country: { type: 'string', nullable: true, defaultValue: null },
        campaignMode: { type: 'string', defaultValue: 'all' },
        campaign: { type: 'string', nullable: true, defaultValue: null },
      },
    },
    items: {
      maxAge: '1h',
      projections: {
        order_id: { type: 'number' },
        name: { type: 'string' },
        category: { type: 'string' },
        quantity: { type: 'number' },
        unit_price: { type: 'number' },
      },
      statement: `
WITH recent AS (SELECT o.id, c.name AS customer, c.country, CAST(o.ordered_at AS DATE) AS day,
  o.status, o.campaign, CAST(o.amount AS DOUBLE) AS amount
FROM demo.orders o JOIN demo.customers c ON c.id = o.customer_id
WHERE o.ordered_at >= CAST($window_from AS TIMESTAMP) AND o.ordered_at < CAST($window_to AS TIMESTAMP)
  AND ($countryMode = 'all' OR CASE WHEN $countryMode = 'include' THEN c.country IS NOT DISTINCT FROM $country ELSE c.country IS DISTINCT FROM $country END)
  AND ($campaignMode = 'all' OR CASE WHEN $campaignMode = 'include' THEN o.campaign IS NOT DISTINCT FROM $campaign ELSE o.campaign IS DISTINCT FROM $campaign END)
ORDER BY o.ordered_at DESC, o.id DESC LIMIT 100)
SELECT i.order_id, p.name, p.category, i.quantity, CAST(i.unit_price AS DOUBLE) AS unit_price
FROM recent r JOIN demo.order_items i ON i.order_id = r.id JOIN demo.products p ON p.id = i.product_id
ORDER BY i.order_id DESC, p.id`,
      params: {
        window_from: { type: 'string' },
        window_to: { type: 'string' },
        countryMode: { type: 'string', defaultValue: 'all' },
        country: { type: 'string', nullable: true, defaultValue: null },
        campaignMode: { type: 'string', defaultValue: 'all' },
        campaign: { type: 'string', nullable: true, defaultValue: null },
      },
    },
  },
});
