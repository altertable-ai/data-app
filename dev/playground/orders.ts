import type { InputOf, OutputOf } from '@altertable/data-app/client';
import {
  dimensionFilter,
  parseCount,
  queryDateTimeRangeParams,
  type DateTimeRangeInput,
  type DimensionSelection,
} from '@altertable/data-app/contract';

import { dataApp } from '@/dev/playground/app';
import {
  campaigns,
  countries,
  period as periodFilter,
} from '@/dev/playground/commerce';

const filters = {
  period: periodFilter,
  country: dimensionFilter({
    key: 'country',
    label: 'Country',
    valueType: 'string',
    selectionMode: 'single',
    options: countries,
  }),
  campaign: dimensionFilter({
    key: 'campaign',
    label: 'Campaign',
    valueType: 'string',
    selectionMode: 'single',
    options: campaigns,
  }),
};
const policy = { maxQueryRows: 300, maxDurationMs: 15000 };

/** Each operation answers one question, so a panel runs only what a reader opens. */
export const operations = {
  orderTotals: dataApp.defineOperation({
    filters,
    policy,
    async run({ query }, input) {
      const { rows } = await query('orderTotals', compared(input));
      const [row] = rows;
      if (!row) throw new Error('Expected one row of totals.');
      return totals(row, input);
    },
  }),
  ordersByCountry: dataApp.defineOperation({
    filters,
    policy,
    async run({ query }, input) {
      const { rows } = await query('ordersByCountry', compared(input));
      return rows.map(row => ({
        country: row.country,
        ...totals(row, input),
      }));
    },
  }),
  ordersByCampaign: dataApp.defineOperation({
    filters,
    policy,
    async run({ query }, input) {
      const { rows } = await query('ordersByCampaign', compared(input));
      return rows.map(row => ({
        campaign: row.campaign,
        ...totals(row, input),
      }));
    },
  }),
  ordersByValue: dataApp.defineOperation({
    filters,
    policy,
    async run({ query }, input) {
      const { rows } = await query('ordersByValue', compared(input));
      return rows.map(row => ({ band: row.band, ...totals(row, input) }));
    },
  }),
  ordersByDay: dataApp.defineOperation({
    filters,
    policy,
    async run({ query }, input) {
      const { rows } = await query('ordersByDay', selected(input));
      return rows.map(row => ({
        day: row.day,
        orderCount: parseCount(row.order_count),
        revenue: amount(row.revenue),
        orderValue: amount(row.order_value),
        refunds: amount(row.refunds),
      }));
    },
  }),
  recentOrders: dataApp.defineOperation({
    filters,
    policy,
    async run({ query }, input) {
      const params = selected(input);
      const [orders, items] = await Promise.all([
        query('orders', params),
        query('items', params),
      ]);
      return {
        orders: orders.rows.map(row => ({
          ...row,
          id: parseCount(row.id),
          amount: amount(row.amount),
        })),
        items: items.rows.map(row => ({
          orderId: parseCount(row.order_id),
          product: row.name,
          category: row.category,
          quantity: parseCount(row.quantity),
          unitPrice: amount(row.unit_price),
        })),
      };
    },
  }),
};

type OrderInput = {
  period: DateTimeRangeInput;
  country: DimensionSelection;
  campaign: DimensionSelection;
};

function selected({ period, country, campaign }: OrderInput) {
  return {
    ...queryDateTimeRangeParams(periodFilter, period, 'window').current,
    countryMode: country.kind,
    country: memberOf(country),
    campaignMode: campaign.kind,
    campaign: memberOf(campaign),
  };
}

/** Both periods in one query. Without a comparison, its bounds stay null. */
function compared(input: OrderInput) {
  return {
    ...selected(input),
    ...queryDateTimeRangeParams(periodFilter, input.period, 'before')
      .comparison,
  };
}

function memberOf(selection: DimensionSelection): string | null {
  const member = selection.kind === 'all' ? undefined : selection.members[0];
  return member?.kind === 'value' ? String(member.value) : null;
}

type TotalsRow = {
  order_count: number;
  revenue: number;
  order_value: number;
  refunds: number;
  order_count_before: number;
  revenue_before: number;
  order_value_before: number;
  refunds_before: number;
};

function totals(row: TotalsRow, { period }: OrderInput) {
  return {
    orderCount: parseCount(row.order_count),
    revenue: amount(row.revenue),
    orderValue: amount(row.order_value),
    refunds: amount(row.refunds),
    previous: period.comparison
      ? {
          orderCount: parseCount(row.order_count_before),
          revenue: amount(row.revenue_before),
          orderValue: amount(row.order_value_before),
          refunds: amount(row.refunds_before),
        }
      : null,
  };
}

function amount(value: number): number {
  if (value < 0) throw new Error('Expected a nonnegative amount.');
  return value;
}

export const { queryNames } = dataApp;
export type OrderTotals = OutputOf<typeof operations.orderTotals>;
export type CountryRevenue = OutputOf<
  typeof operations.ordersByCountry
>[number];
export type OrderDay = OutputOf<typeof operations.ordersByDay>[number];
export type OrderBand = OutputOf<typeof operations.ordersByValue>[number];
export type RecentOrders = OutputOf<typeof operations.recentOrders>;
export type RecentOrdersInput = InputOf<typeof operations.recentOrders>;
export type Order = RecentOrders['orders'][number];
export type OrderItem = RecentOrders['items'][number];
