import { defineDataApp } from '@altertable/data-app';

export const dataApp = defineDataApp({
  title: 'Orders',
  description:
    'Explore revenue, orders, and products across countries and reporting periods.',
  scope: { organization: 'demo', environment: 'sample' },
  appearance: { theme: 'system' },
  queries: {
    ordersByCountry: {
      projections: {
        country: { type: 'string' },
        order_count: { type: 'number' },
        revenue: { type: 'number' },
        order_value: { type: 'number' },
        refunds: { type: 'number' },
      },
      statement: `
SELECT c.country, count(o.id) AS order_count,
  CAST(coalesce(sum(o.amount) FILTER (WHERE o.status = 'paid'), 0) AS DOUBLE) AS revenue,
  CAST(coalesce(sum(o.amount), 0) AS DOUBLE) AS order_value,
  CAST(coalesce(sum(o.amount) FILTER (WHERE o.status = 'refunded'), 0) AS DOUBLE) AS refunds
FROM demo.customers c LEFT JOIN demo.orders o ON o.customer_id = c.id AND o.ordered_at >= CAST($window_from AS TIMESTAMP) AND o.ordered_at < CAST($window_to AS TIMESTAMP)
WHERE ($countryMode = 'all' OR CASE WHEN $countryMode = 'include' THEN c.country IS NOT DISTINCT FROM $country ELSE c.country IS DISTINCT FROM $country END)
GROUP BY c.country ORDER BY revenue DESC, c.country`,
      params: {
        window_from: { type: 'string' },
        window_to: { type: 'string' },
        countryMode: { type: 'string', defaultValue: 'all' },
        country: {
          type: 'string',
          nullable: true,
          defaultValue: null,
        },
      },
    },
    ordersByDay: {
      projections: { day: { type: 'string' }, order_count: { type: 'number' } },
      statement: `
SELECT CAST(g.day AS DATE) AS day, count(o.id) AS order_count
FROM generate_series(CAST($window_from AS DATE), CAST(CAST($window_to AS TIMESTAMP) - INTERVAL 1 MICROSECOND AS DATE), INTERVAL 1 DAY) g(day)
LEFT JOIN (
  SELECT o.id, o.ordered_at FROM demo.orders o JOIN demo.customers c ON c.id = o.customer_id
  WHERE o.ordered_at >= CAST($window_from AS TIMESTAMP) AND o.ordered_at < CAST($window_to AS TIMESTAMP) AND ($countryMode = 'all' OR CASE WHEN $countryMode = 'include' THEN c.country IS NOT DISTINCT FROM $country ELSE c.country IS DISTINCT FROM $country END)
) o ON CAST(o.ordered_at AS DATE) = CAST(g.day AS DATE)
GROUP BY 1 ORDER BY 1`,
      params: {
        window_from: { type: 'string' },
        window_to: { type: 'string' },
        countryMode: { type: 'string', defaultValue: 'all' },
        country: {
          type: 'string',
          nullable: true,
          defaultValue: null,
        },
      },
    },
    ordersByValue: {
      projections: {
        band: { type: 'string' },
        order_count: { type: 'number' },
      },
      statement: `
SELECT CASE WHEN o.amount < 100 THEN 'Under $100' WHEN o.amount < 250 THEN '$100–250'
  WHEN o.amount < 500 THEN '$250–500' ELSE '$500 and over' END AS band, count(*) AS order_count
FROM demo.orders o JOIN demo.customers c ON c.id = o.customer_id WHERE o.ordered_at >= CAST($window_from AS TIMESTAMP) AND o.ordered_at < CAST($window_to AS TIMESTAMP) AND ($countryMode = 'all' OR CASE WHEN $countryMode = 'include' THEN c.country IS NOT DISTINCT FROM $country ELSE c.country IS DISTINCT FROM $country END)
GROUP BY band ORDER BY min(o.amount)`,
      params: {
        window_from: { type: 'string' },
        window_to: { type: 'string' },
        countryMode: { type: 'string', defaultValue: 'all' },
        country: {
          type: 'string',
          nullable: true,
          defaultValue: null,
        },
      },
    },
    ordersByCampaign: {
      projections: {
        campaign: { type: 'string' },
        order_count: { type: 'number' },
        revenue: { type: 'number' },
      },
      statement: `
SELECT o.campaign AS campaign, count(*) AS order_count,
  CAST(coalesce(sum(o.amount) FILTER (WHERE o.status = 'paid'), 0) AS DOUBLE) AS revenue
FROM demo.orders o JOIN demo.customers c ON c.id = o.customer_id WHERE o.ordered_at >= CAST($window_from AS TIMESTAMP) AND o.ordered_at < CAST($window_to AS TIMESTAMP) AND ($countryMode = 'all' OR CASE WHEN $countryMode = 'include' THEN c.country IS NOT DISTINCT FROM $country ELSE c.country IS DISTINCT FROM $country END)
GROUP BY o.campaign ORDER BY order_count DESC, o.campaign`,
      params: {
        window_from: { type: 'string' },
        window_to: { type: 'string' },
        countryMode: { type: 'string', defaultValue: 'all' },
        country: {
          type: 'string',
          nullable: true,
          defaultValue: null,
        },
      },
    },
    previousPeriod: {
      projections: {
        order_count: { type: 'number' },
        revenue: { type: 'number' },
        order_value: { type: 'number' },
        refunds: { type: 'number' },
      },
      statement: `
SELECT count(o.id) AS order_count,
  CAST(coalesce(sum(o.amount) FILTER (WHERE o.status = 'paid'), 0) AS DOUBLE) AS revenue,
  CAST(coalesce(sum(o.amount), 0) AS DOUBLE) AS order_value,
  CAST(coalesce(sum(o.amount) FILTER (WHERE o.status = 'refunded'), 0) AS DOUBLE) AS refunds
FROM demo.orders o JOIN demo.customers c ON c.id = o.customer_id
WHERE $enabled AND o.ordered_at >= CAST($window_from AS TIMESTAMP) AND o.ordered_at < CAST($window_to AS TIMESTAMP) AND ($countryMode = 'all' OR CASE WHEN $countryMode = 'include' THEN c.country IS NOT DISTINCT FROM $country ELSE c.country IS DISTINCT FROM $country END)`,
      params: {
        window_from: { type: 'string' },
        window_to: { type: 'string' },
        countryMode: { type: 'string', defaultValue: 'all' },
        country: {
          type: 'string',
          nullable: true,
          defaultValue: null,
        },
        enabled: { type: 'boolean', defaultValue: false },
      },
    },
    orders: {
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
WHERE o.ordered_at >= CAST($window_from AS TIMESTAMP) AND o.ordered_at < CAST($window_to AS TIMESTAMP) AND ($countryMode = 'all' OR CASE WHEN $countryMode = 'include' THEN c.country IS NOT DISTINCT FROM $country ELSE c.country IS DISTINCT FROM $country END)
ORDER BY o.ordered_at DESC, o.id DESC LIMIT 100`,
      params: {
        window_from: { type: 'string' },
        window_to: { type: 'string' },
        countryMode: { type: 'string', defaultValue: 'all' },
        country: {
          type: 'string',
          nullable: true,
          defaultValue: null,
        },
      },
    },
    items: {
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
WHERE o.ordered_at >= CAST($window_from AS TIMESTAMP) AND o.ordered_at < CAST($window_to AS TIMESTAMP) AND ($countryMode = 'all' OR CASE WHEN $countryMode = 'include' THEN c.country IS NOT DISTINCT FROM $country ELSE c.country IS DISTINCT FROM $country END)
ORDER BY o.ordered_at DESC, o.id DESC LIMIT 100)
SELECT i.order_id, p.name, p.category, i.quantity, CAST(i.unit_price AS DOUBLE) AS unit_price
FROM recent r JOIN demo.order_items i ON i.order_id = r.id JOIN demo.products p ON p.id = i.product_id
ORDER BY i.order_id DESC, p.id`,
      params: {
        window_from: { type: 'string' },
        window_to: { type: 'string' },
        countryMode: { type: 'string', defaultValue: 'all' },
        country: {
          type: 'string',
          nullable: true,
          defaultValue: null,
        },
      },
    },
  },
});
