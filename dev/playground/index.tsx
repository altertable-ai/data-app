import {
  createDataContext,
  defineDataIdentifiers,
  TextWidget,
  createDataHooks,
  DataApp,
  DataSection,
  Grid,
  GridItem,
  Stack,
  TextContent,
  injectDataAppStyles,
  mountDataApp,
  MetricWidget,
  TableWidget,
  Button,
  VisualizationWidget,
  type DatasetDefinition,
} from '@altertable/data-app-react';
import { Sheet } from '@altertable/data-app-react/ui';
import { createDataClient } from '@altertable/data-app/client';
import {
  formatCount,
  formatMetric,
  formatPercent,
  type MetricFormat,
} from '@altertable/data-app/format';
import { KEY_SEPARATOR } from '@altertable/data-app/internal';
import { useMemo, useState } from 'react';

import { dataApp } from '@/dev/playground/app';
import {
  CountryRanking,
  DailyLineChart,
  OrderValuePieChart,
} from '@/dev/playground/order-charts';
import {
  operations,
  queryNames,
  type RecentOrders,
  type RecentOrdersInput,
  type OrderTotals,
  type Order,
  type OrderItem,
} from '@/dev/playground/orders';

const currency: MetricFormat = { kind: 'currency', currency: 'USD' };
const count: MetricFormat = { kind: 'count' };
const identifiers = defineDataIdentifiers({
  tables: {
    orders: { catalog: 'memory', schema: 'demo', name: 'orders' },
    customers: { catalog: 'memory', schema: 'demo', name: 'customers' },
    products: { catalog: 'memory', schema: 'demo', name: 'products' },
    items: { catalog: 'memory', schema: 'demo', name: 'order_items' },
  },
  columns: {
    amount: { table: 'orders', name: 'amount' },
    status: { table: 'orders', name: 'status' },
    orderedAt: { table: 'orders', name: 'ordered_at' },
    country: { table: 'customers', name: 'country' },
    quantity: { table: 'items', name: 'quantity' },
    unitPrice: { table: 'items', name: 'unit_price' },
    product: { table: 'products', name: 'name' },
  },
});
const { DataIdentifier } = identifiers;
const orderDataContext = createDataContext(queryNames)({
  identifiers: identifiers.definitions,
  description: (
    <>
      Sample commerce activity in <DataIdentifier id="tables.orders" /> and{' '}
      <DataIdentifier id="tables.customers" />, with product detail from{' '}
      <DataIdentifier id="tables.products" /> and{' '}
      <DataIdentifier id="tables.items" />. The six-month seed models busier
      weekdays, an Autumn essentials campaign, growing French demand, and a
      recent refund increase.
    </>
  ),
  glossary: {
    orders: {
      term: 'Orders',
      definition: (
        <>
          Orders placed within the selected UTC dates using{' '}
          <DataIdentifier id="columns.orders.orderedAt" />, in any status. Days
          and countries without orders count as a measured zero.
        </>
      ),
      queryNames: [
        queryNames.ordersByCountry,
        queryNames.ordersByDay,
        queryNames.ordersByCampaign,
        queryNames.orderTotals,
      ],
    },
    revenue: {
      term: 'Paid revenue',
      definition: (
        <>
          Sum of <DataIdentifier id="columns.orders.amount" /> in USD where{' '}
          <DataIdentifier id="columns.orders.status" /> is paid. Pending and
          refunded orders are excluded; refunds are reported separately.
        </>
      ),
      queryNames: [queryNames.ordersByCountry, queryNames.orderTotals],
    },
    refunds: {
      term: 'Refunds',
      definition: (
        <>
          Full <DataIdentifier id="columns.orders.amount" /> of refunded orders
          in USD, attributed to <DataIdentifier id="columns.orders.orderedAt" />{' '}
          rather than a refund date.
        </>
      ),
      queryNames: [queryNames.ordersByCountry, queryNames.orderTotals],
    },
    orderValue: {
      term: 'Order value',
      definition: (
        <>
          Sum of <DataIdentifier id="columns.orders.amount" /> in USD across all
          statuses, including pending and refunded orders. Amounts are derived
          from <DataIdentifier id="columns.items.quantity" /> ×{' '}
          <DataIdentifier id="columns.items.unitPrice" />.
        </>
      ),
      queryNames: [
        queryNames.ordersByCountry,
        queryNames.ordersByValue,
        queryNames.orderTotals,
      ],
    },
  },
});
const { defineView } = createDataHooks(createDataClient({ operations }));
const totalsView = defineView({
  dataContext: orderDataContext,
  operation: 'orderTotals',
});
const countryView = defineView({
  dataContext: orderDataContext,
  operation: 'ordersByCountry',
  emptyFallback: { title: 'No matching countries' },
});
const campaignView = defineView({
  dataContext: orderDataContext,
  operation: 'ordersByCampaign',
  emptyFallback: { title: 'No orders in this range' },
});
const valueView = defineView({
  dataContext: orderDataContext,
  operation: 'ordersByValue',
  emptyFallback: {
    title: 'No orders',
    description: 'No orders in the selected UTC dates.',
  },
});
const dayView = defineView({
  dataContext: orderDataContext,
  operation: 'ordersByDay',
  emptyFallback: { title: 'No days in this range' },
});
const recentView = defineView({
  dataContext: orderDataContext,
  operation: 'recentOrders',
  isEmpty: ({ orders }) => orders.length === 0,
  emptyFallback: { title: 'No orders in this range' },
});
const orderCountMetric = totalsView.metric(
  {
    id: 'order-count',
    glossaryId: 'orders',
    label: 'Orders',
    format: { kind: 'count', compact: true },
  },
  data => ({ current: data.orderCount, previous: data.previous?.orderCount })
);
const revenueMetric = totalsView.metric(
  {
    id: 'order-revenue',
    glossaryId: 'revenue',
    label: 'Paid revenue',
    format: currency,
  },
  data => ({ current: data.revenue, previous: data.previous?.revenue })
);
const orderValueMetric = totalsView.metric(
  {
    id: 'total-order-value',
    glossaryId: 'orderValue',
    label: 'Order value',
    format: currency,
  },
  data => ({ current: data.orderValue, previous: data.previous?.orderValue })
);
const refundsMetric = totalsView.metric(
  {
    id: 'refunds',
    glossaryId: 'refunds',
    label: 'Refunds',
    format: currency,
    favorableDirection: 'down',
  },
  data => ({ current: data.refunds, previous: data.previous?.refunds })
);

type Measured = Omit<OrderTotals, 'previous'> &
  Partial<Pick<OrderTotals, 'previous'>>;
/** Each names the term it measures, so any breakdown can split that number. */
const measures = {
  orderCount: {
    label: 'Orders',
    value: (row: Measured) => row.orderCount,
    format: count,
    glossaryId: 'orders',
    previous: (row: Measured) => row.previous?.orderCount,
  },
  revenue: {
    label: 'Paid revenue',
    value: (row: Measured) => row.revenue,
    format: currency,
    glossaryId: 'revenue',
    previous: (row: Measured) => row.previous?.revenue,
  },
  orderValue: {
    label: 'Order value',
    value: (row: Measured) => row.orderValue,
    format: currency,
    glossaryId: 'orderValue',
    previous: (row: Measured) => row.previous?.orderValue,
  },
  refunds: {
    label: 'Refunds',
    value: (row: Measured) => row.refunds,
    format: currency,
    glossaryId: 'refunds',
    previous: (row: Measured) => row.previous?.refunds,
  },
} as const;
const countryDataset = countryView.dataset({
  name: 'Paid revenue by country',
  rowKey: row => row.country,
  evidence: { id: 'revenue', glossaryIds: ['revenue', 'orders'] },
  columns: {
    country: { value: row => row.country, filter: 'country' },
    ...measures,
  },
});
const campaignDataset = campaignView.dataset({
  name: 'Orders by campaign',
  rowKey: row => row.campaign,
  evidence: { id: 'orders-by-campaign', glossaryIds: ['orders', 'revenue'] },
  columns: {
    campaign: { value: row => row.campaign, filter: 'campaign' },
    ...measures,
  },
});
const dayDataset = dayView.dataset({
  name: 'Orders per day',
  rowKey: row => row.day,
  evidence: {
    id: 'orders-per-day',
    queryNames: [queryNames.ordersByDay],
    glossaryIds: ['orders'],
  },
  columns: {
    day: { value: row => row.day, filter: 'period' },
    ...measures,
  },
});
const valueDataset = valueView.dataset({
  name: 'Orders by value',
  rowKey: row => row.band,
  evidence: {
    id: 'order-values',
    queryNames: [queryNames.ordersByValue],
    glossaryIds: ['orderValue', 'orders'],
  },
  columns: {
    band: { label: 'Order size', value: row => row.band },
    ...measures,
  },
});
const orderDefinition = {
  name: 'Recent orders',
  select: (data: RecentOrders) => data.orders,
  rowKey: (row: Order) => row.id,
  evidence: {
    id: 'order-details',
    queryNames: [queryNames.orders, queryNames.items],
    glossaryIds: ['orders', 'orderValue'] as const,
  },
  emptyFallback: { title: 'No orders in this range' },
  columns: {
    id: { label: 'Order', value: row => row.id },
    day: { label: 'Date', value: row => row.day, filter: 'period' as const },
    customer: { value: row => row.customer },
    country: { value: row => row.country, filter: 'country' as const },
    status: { value: row => row.status },
    campaign: { value: row => row.campaign, filter: 'campaign' as const },
    amount: {
      label: 'Order value',
      value: row => row.amount,
      format: currency,
    },
  },
} satisfies DatasetDefinition<RecentOrders, RecentOrdersInput, Order>;
const ordersDataset = recentView.dataset(orderDefinition);
const itemDefinition = {
  name: 'Items for recent orders',
  select: (data: RecentOrders) => data.items,
  rowKey: (row: OrderItem) => [row.orderId, row.product].join(KEY_SEPARATOR),
  evidence: {
    id: 'order-items',
    queryNames: [queryNames.orders, queryNames.items],
    glossaryIds: ['orders', 'orderValue'] as const,
  },
  emptyFallback: { title: 'No items' },
  columns: {
    orderId: { label: 'Order ID', value: row => row.orderId },
    product: { value: row => row.product },
    category: { value: row => row.category },
    quantity: { value: row => row.quantity },
    unitPrice: { value: row => row.unitPrice, format: currency },
    lineTotal: { value: row => row.quantity * row.unitPrice, format: currency },
  },
} satisfies DatasetDefinition<RecentOrders, RecentOrdersInput, OrderItem>;
const itemsDataset = recentView.dataset(itemDefinition);
const periodDataset = totalsView.dataset({
  name: 'Period totals',
  select: (data, input) => [
    { period: 'Selected', ...data, ...input.period.range },
    ...(data.previous && input.period.comparison
      ? [{ period: 'Previous', ...data.previous, ...input.period.comparison }]
      : []),
  ],
  rowKey: row => row.period,
  evidence: {
    id: 'period-totals',
    glossaryIds: ['orders', 'revenue', 'orderValue', 'refunds'],
  },
  columns: {
    period: { value: row => row.period },
    start: { value: row => row.from.toISOString() },
    end: { value: row => row.to.toISOString() },
    orderCount: { label: 'Orders', value: row => row.orderCount },
    revenue: {
      label: 'Paid revenue',
      value: row => row.revenue,
      format: currency,
    },
    orderValue: { value: row => row.orderValue, format: currency },
    refunds: { value: row => row.refunds, format: currency },
  },
});

const summaryContent = countryView.content(result => (
  <TextWidget
    title="What the selected period shows"
    dataset={countryDataset}
    source={result}
  >
    {countries => {
      const orders = countries.reduce((sum, row) => sum + row.orderCount, 0);
      const paid = countries.reduce((sum, row) => sum + row.revenue, 0);
      const leading = countries[0];
      return (
        <p>
          {orders === 0
            ? 'No orders were placed in this scope; the zero values below are measured.'
            : paid > 0 && leading
              ? `${leading.country} contributes ${formatPercent(leading.revenue / paid)} of paid revenue across ${formatCount(orders, { compact: true })} orders. Compare periods to see how sales and refunds change.`
              : `${formatCount(orders, { compact: true })} orders were placed, with no paid revenue in this scope.`}
        </p>
      );
    }}
  </TextWidget>
));
const totalsContent = totalsView.content(result => (
  <Grid columns={4} minItemWidth="compact">
    <MetricWidget
      metric={orderCountMetric}
      source={result}
      description="Orders placed in any status."
    />
    <MetricWidget
      metric={revenueMetric}
      source={result}
      description="Paid orders only; pending and refunded orders excluded."
    />
    <MetricWidget
      metric={orderValueMetric}
      source={result}
      description="All statuses, including pending orders and refunds."
    />
    <MetricWidget
      metric={refundsMetric}
      source={result}
      description="Refunded order value, attributed to the order date."
    />
  </Grid>
));
const dayContent = dayView.content(result => (
  <VisualizationWidget
    title="Orders per day"
    description="Daily order count. Days without orders stay on the chart as zero."
    dataset={dayDataset}
    source={result}
  >
    {(days, actions) => <DailyLineChart days={days} itemActions={actions} />}
  </VisualizationWidget>
));
const valueContent = valueView.content(result => (
  <VisualizationWidget
    title="Order value"
    description="Share of orders by amount, in value bands."
    dataset={valueDataset}
    source={result}
  >
    {bands => <OrderValuePieChart bands={bands} />}
  </VisualizationWidget>
));
const countryContent = countryView.content(result => (
  <VisualizationWidget
    title="Paid revenue by country"
    description="Highest paid revenue first. Countries whose customers placed no orders show $0."
    dataset={countryDataset}
    source={result}
    skeleton={{ variant: 'ranking', rows: 5 }}
  >
    {(countries, actions) => (
      <CountryRanking countries={countries} itemActions={actions} />
    )}
  </VisualizationWidget>
));

type RecentOrdersSource = Parameters<
  Parameters<typeof recentView.content>[0]
>[0];
type RecentOrdersProps = { result: RecentOrdersSource };

function RecentOrdersSection({ result }: RecentOrdersProps) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const selectedOrder = result.loading
    ? undefined
    : result.data.orders.find(order => order.id === selectedId);
  const tableDataset = useMemo(
    () =>
      recentView.dataset({
        ...orderDefinition,
        columns: {
          ...orderDefinition.columns,
          id: {
            label: 'Order',
            value: row => row.id,
            cell: row => (
              <Button variant="ghost" onClick={() => setSelectedId(row.id)}>
                #{row.id}
              </Button>
            ),
          },
        },
      }),
    []
  );
  const detailDataset = useMemo(
    () =>
      recentView.dataset<OrderItem>({
        ...itemDefinition,
        name: 'Products',
        select: data => data.items.filter(item => item.orderId === selectedId),
      }),
    [selectedId]
  );
  return (
    <>
      <TableWidget
        dataset={tableDataset}
        source={result}
        description="Latest 100 orders in the selected range. Select an order to inspect its products."
        // The pager already states the total.
        showCount={false}
        pagination={{ pageSize: 10 }}
        search={{
          label: 'Search recent orders',
          value: search,
          onChange: setSearch,
          attributes: [
            { name: 'order', getter: order => String(order.id) },
            { name: 'customer', getter: order => order.customer },
            { name: 'country', getter: order => order.country },
            { name: 'status', getter: order => order.status },
            { name: 'campaign', getter: order => order.campaign },
          ],
        }}
      />
      <Sheet
        open={!!selectedOrder}
        onOpenChange={open => {
          if (!open) setSelectedId(null);
        }}
        title={`Order #${selectedOrder?.id ?? ''}`}
        description={
          selectedOrder
            ? `${selectedOrder.customer} · ${selectedOrder.country} · ${selectedOrder.day} · ${selectedOrder.status}`
            : undefined
        }
      >
        {selectedOrder && (
          <Stack>
            <TextContent>
              <p>
                {selectedOrder.campaign} ·{' '}
                {formatMetric(selectedOrder.amount, currency)} total order
                value.
              </p>
            </TextContent>
            <TableWidget
              dataset={detailDataset}
              description="Items in this order. CSV export includes all items for the latest 100 orders in scope."
              source={result}
              pagination={false}
            />
          </Stack>
        )}
      </Sheet>
    </>
  );
}
const recentContent = recentView.content(result => (
  <RecentOrdersSection key={JSON.stringify(result.input)} result={result} />
));
function App() {
  return (
    <DataApp
      view={totalsView}
      summaryViews={[countryView, dayView, valueView, recentView]}
      datasets={[
        countryDataset,
        dayDataset,
        valueDataset,
        ordersDataset,
        itemsDataset,
        periodDataset,
      ]}
      // The campaign breakdown has no widget: its query runs only from a panel.
      explore={[
        orderCountMetric,
        revenueMetric,
        orderValueMetric,
        refundsMetric,
        countryDataset,
        campaignDataset,
        valueDataset,
        dayDataset,
      ]}
    >
      <Stack aria-label="Order results">
        <DataSection content={summaryContent} />
        <DataSection content={totalsContent} />
        <Grid columns={3}>
          <GridItem span={2}>
            <DataSection content={dayContent} />
          </GridItem>
          <DataSection content={valueContent} />
        </Grid>
        <DataSection content={countryContent} />
        <DataSection content={recentContent} />
      </Stack>
    </DataApp>
  );
}
injectDataAppStyles();
mountDataApp({ app: dataApp, component: App });
