import type { InputOf, OutputOf } from '@altertable/data-app/client';
import {
  dimensionFilter,
  parseCount,
  queryDateTimeRangeParams,
  type QueryRow,
} from '@altertable/data-app/contract';

import { dataApp } from '@/dev/playground/app';
import { countries, period as periodFilter } from '@/dev/playground/commerce';

const countryFilter = dimensionFilter({
  key: 'country',
  label: 'Country',
  valueType: 'string',
  selectionMode: 'single',
  options: countries,
});
function amount(value: number): number {
  if (value < 0) throw new Error('Expected a nonnegative amount.');
  return value;
}
function totals(
  row: QueryRow<typeof dataApp.queries.previousPeriod.projections>
) {
  return {
    orderCount: parseCount(row.order_count),
    revenue: amount(row.revenue),
    orderValue: amount(row.order_value),
    refunds: amount(row.refunds),
  };
}
export const operations = {
  orderOverview: dataApp.defineOperation({
    filters: { period: periodFilter, country: countryFilter },
    policy: { maxQueryRows: 300, maxDurationMs: 15000 },
    async run({ query }, { country, period }) {
      const member = country.kind === 'all' ? undefined : country.members[0];
      const bounds = queryDateTimeRangeParams(periodFilter, period, 'window');
      const params = {
        ...bounds.current,
        countryMode: country.kind,
        country: member?.kind === 'value' ? member.value : null,
      };
      const [
        countryResult,
        dayResult,
        bandResult,
        previousResult,
        orderResult,
        itemResult,
        campaignResult,
        ...before
      ] = await Promise.all([
        query('ordersByCountry', params),
        query('ordersByDay', params),
        query('ordersByValue', params),
        query('previousPeriod', {
          ...params,
          ...(bounds.comparison ?? bounds.current),
          enabled: bounds.comparison !== null,
        }),
        query('orders', params),
        query('items', params),
        query('ordersByCampaign', params),
        // The same breakdowns one period earlier, so changes can be split.
        ...(bounds.comparison
          ? ([
              query('ordersByCountry', { ...params, ...bounds.comparison }),
              query('ordersByValue', { ...params, ...bounds.comparison }),
              query('ordersByCampaign', { ...params, ...bounds.comparison }),
            ] as const)
          : []),
      ]);
      const countriesBefore = new Map(
        before[0]?.rows.map(row => [row.country, totals(row)])
      );
      const bandsBefore = new Map(
        before[1]?.rows.map(row => [row.band, parseCount(row.order_count)])
      );
      const campaignsBefore = new Map(
        before[2]?.rows.map(row => [
          row.campaign,
          {
            orderCount: parseCount(row.order_count),
            revenue: amount(row.revenue),
          },
        ])
      );
      return {
        countries: countryResult.rows.map(row => ({
          country: row.country,
          ...totals(row),
          before: countriesBefore.get(row.country),
        })),
        campaigns: [
          ...new Set([
            ...campaignResult.rows.map(row => row.campaign),
            ...campaignsBefore.keys(),
          ]),
        ].map(campaign => {
          const row = campaignResult.rows.find(
            each => each.campaign === campaign
          );
          return {
            campaign,
            orderCount: parseCount(row?.order_count ?? 0),
            revenue: amount(row?.revenue ?? 0),
            before: campaignsBefore.get(campaign),
          };
        }),
        days: dayResult.rows.map(row => ({
          day: row.day,
          orderCount: parseCount(row.order_count),
        })),
        bands: [
          ...new Set([
            ...bandResult.rows.map(row => row.band),
            ...bandsBefore.keys(),
          ]),
        ].map(band => ({
          band,
          orderCount: parseCount(
            bandResult.rows.find(row => row.band === band)?.order_count ?? 0
          ),
          before: bandsBefore.get(band),
        })),
        orders: orderResult.rows.map(row => ({
          ...row,
          id: parseCount(row.id),
          amount: amount(row.amount),
        })),
        items: itemResult.rows.map(row => ({
          orderId: parseCount(row.order_id),
          product: row.name,
          category: row.category,
          quantity: parseCount(row.quantity),
          unitPrice: amount(row.unit_price),
        })),
        previous: bounds.comparison ? totals(previousResult.rows[0]!) : null,
      };
    },
  }),
};
export const queryNames = operations.orderOverview.queryNames;
export type OrderInput = InputOf<typeof operations.orderOverview>;
export type OrderOverview = OutputOf<typeof operations.orderOverview>;
export type CountryRevenue = OrderOverview['countries'][number];
export type OrderDay = OrderOverview['days'][number];
export type OrderBand = OrderOverview['bands'][number];
export type Order = OrderOverview['orders'][number];
export type OrderItem = OrderOverview['items'][number];

function sum<Row>(rows: readonly Row[], value: (row: Row) => number) {
  return rows.reduce((total, row) => total + value(row), 0);
}
export function summarizeOrders({ countries, days }: OrderOverview) {
  return {
    orderCount: sum(days, day => day.orderCount),
    revenue: sum(countries, country => country.revenue),
    orderValue: sum(countries, country => country.orderValue),
    refunds: sum(countries, country => country.refunds),
  };
}
