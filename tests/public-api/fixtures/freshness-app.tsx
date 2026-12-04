import { defineDataApp, type QueryMaxAge } from '@altertable/data-app';
import {
  createDataContext,
  createDataHooks,
  DataApp,
  DataSection,
  injectDataAppStyles,
  mountDataApp,
} from '@altertable/data-app-react';
import {
  dateTimeRangeFilter,
  queryDateTimeRangeParams,
} from '@altertable/data-app/contract';

import '@/tests/public-api/fixtures/query-api-lakehouse';

/** Tests set this before the app loads to vary its cache declarations and zone;
 * `liveQuery` leaves one query without maxAge. */
const fixture: {
  maxAge?: QueryMaxAge;
  timeZone?: string;
  liveQuery?: boolean;
} = (window as { freshnessFixture?: object }).freshnessFixture ?? {};

const maxAge = fixture.maxAge ?? '1h';
const dataApp = defineDataApp({
  title: 'Order volume',
  description: 'Orders placed in the selected period, refreshed hourly.',
  scope: { organization: 'test', environment: 'test' },
  queries: {
    orders: {
      statement: `SELECT count(*) AS orders FROM orders
        WHERE placed_at >= CAST($period_from AS TIMESTAMP)
          AND placed_at < CAST($period_to AS TIMESTAMP)`,
      params: {
        period_from: { type: 'string' },
        period_to: { type: 'string' },
      },
      projections: { orders: { type: 'number' } },
      maxAge,
    },
    live: {
      statement: 'SELECT 1 AS live',
      params: {},
      projections: { live: { type: 'number' } },
      ...(!fixture.liveQuery && { maxAge }),
    },
  },
});
const period = dateTimeRangeFilter({
  key: 'period',
  label: 'Period',
  defaultValue: '1d',
  comparison: 'on',
  ...(fixture.timeZone && { timeZone: fixture.timeZone }),
});
const operations = dataApp.defineOperations({
  orders: dataApp.defineOperation({
    filters: { period },
    policy: { maxQueryRows: 1 },
    async run({ query }, input) {
      const bounds = queryDateTimeRangeParams(period, input.period, 'period');
      const current = await query('orders', bounds.current);
      const previous = bounds.comparison
        ? await query('orders', bounds.comparison)
        : null;
      return {
        orders: current.rows[0]!.orders,
        previous: previous?.rows[0]!.orders ?? null,
      };
    },
  }),
});
const dataContext = createDataContext(dataApp.queryNames)({
  description: 'Orders placed in the selected period.',
  glossary: {},
});
const { defineView } = createDataHooks(operations.createDataClient());
const orders = defineView({ operation: 'orders', dataContext });
const content = orders.content(source =>
  source.loading ? (
    <p>Loading orders</p>
  ) : (
    <p>
      <output aria-label="Orders">
        {source.data.orders.toLocaleString('en-US')}
      </output>{' '}
      orders, against{' '}
      <output aria-label="Previous orders">
        {source.data.previous?.toLocaleString('en-US')}
      </output>{' '}
      in the previous period
    </p>
  )
);

function App() {
  return (
    <DataApp view={orders}>
      <DataSection content={content} label="Orders" />
    </DataApp>
  );
}
injectDataAppStyles();
mountDataApp({ app: dataApp, component: App });
