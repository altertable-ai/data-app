import { Ranking } from '@altertable/data-app-react';
import { LineChart, PieChart } from '@altertable/data-app-react/ui';
import {
  formatCount,
  formatMetric,
  pluralize,
} from '@altertable/data-app/format';

import type {
  CountryRevenue,
  OrderDay,
  OrderBand,
} from '@/dev/playground/orders';

const dayLabel = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
const currency = { kind: 'currency', currency: 'USD' } as const;
type DailyLineChartProps = { days: readonly OrderDay[] };

export function DailyLineChart({ days }: DailyLineChartProps) {
  return (
    <LineChart
      ariaLabel="Orders per day"
      unit="orders"
      formatValue={value => formatCount(value, { compact: true })}
      items={days.map(day => ({
        id: day.day,
        label: dayLabel.format(new Date(day.day)),
        value: day.orderCount,
        time: new Date(day.day).getTime(),
      }))}
    />
  );
}
type OrderValuePieChartProps = { bands: readonly OrderBand[] };

export function OrderValuePieChart({ bands }: OrderValuePieChartProps) {
  return (
    <PieChart
      ariaLabel="Order value distribution"
      unit="orders"
      valueFormat={value => formatCount(value, { compact: true })}
      rows={bands.map(band => ({
        id: band.band,
        label: band.band,
        value: band.orderCount,
      }))}
      id="id"
      label="label"
      value="value"
    />
  );
}
type CountryRankingProps = {
  countries: readonly CountryRevenue[];
};

export function CountryRanking({ countries }: CountryRankingProps) {
  return (
    <Ranking
      aria-label="Paid revenue by country"
      formatValue={value => formatMetric(value, currency)}
      items={countries.map(({ country, orderCount, revenue }) => ({
        id: country,
        label: country,
        value: revenue,
        detail: `${formatCount(orderCount)} ${pluralize(orderCount, 'order')}`,
      }))}
    />
  );
}
