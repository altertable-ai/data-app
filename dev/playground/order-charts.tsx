import {
  LineChart,
  PieChart,
  RankedList,
  type ItemActions,
} from '@altertable/data-app-react/ui';
import { formatCount, pluralize } from '@altertable/data-app/format';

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
type DailyLineChartProps = {
  days: readonly OrderDay[];
  itemActions: ItemActions<OrderDay>;
};

export function DailyLineChart({ days, itemActions }: DailyLineChartProps) {
  return (
    <LineChart
      ariaLabel="Orders per day"
      unit="orders"
      formatValue={value => formatCount(value, { compact: true })}
      items={days.map(day => ({
        ...day,
        id: day.day,
        label: dayLabel.format(new Date(day.day)),
        value: day.orderCount,
        time: new Date(day.day).getTime(),
      }))}
      itemActions={itemActions}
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
  itemActions: ItemActions<CountryRevenue>;
};

export function CountryRanking({
  countries,
  itemActions,
}: CountryRankingProps) {
  return (
    <RankedList
      ariaLabel="Paid revenue by country"
      rows={countries.map(row => ({
        ...row,
        orders: `${formatCount(row.orderCount)} ${pluralize(row.orderCount, 'order')}`,
      }))}
      id="country"
      label="country"
      value="revenue"
      detail="orders"
      valueFormat={currency}
      itemActions={itemActions}
    />
  );
}
