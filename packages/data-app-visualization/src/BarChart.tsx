import type { MetricFormat } from '@altertable/data-app/format';

import type { CartesianChartItem, CartesianChartProps } from './chart-data.ts';
import { ItemChart } from './ItemChart.tsx';

export type BarChartItem = CartesianChartItem;

export type BarChartProps<Row extends BarChartItem = BarChartItem> =
  CartesianChartProps<Row> & {
    /** @deprecated Bar charts always show their value axis. */
    showYAxis?: boolean;
    /** @deprecated Bar charts fit every item without scrolling. */
    scrollToEnd?: boolean;
    /** Formats the vertical axis and, unless overridden, inspected values. */
    valueFormat?: MetricFormat;
  };

/** Nonnegative values as bars over items with times, or over item labels.
 * @deprecated Use `<Chart>` with `mark: 'bar'`, which reads rows directly and draws grouped or stacked series. */
export function BarChart<Row extends BarChartItem>({
  showYAxis: _showYAxis,
  scrollToEnd: _scrollToEnd,
  ...props
}: BarChartProps<Row>) {
  return <ItemChart {...props} mark="bar" />;
}
