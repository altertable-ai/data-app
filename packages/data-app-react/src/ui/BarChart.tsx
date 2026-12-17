import type { MetricFormat } from '@altertable/data-app/format';

import type { CartesianChartProps, ChartItem } from './chart-data.ts';
import { ItemChart } from './ItemChart.tsx';

export type BarChartItem = ChartItem & {
  /** Milliseconds since the Unix epoch. Enables adaptive time ticks when no item actions are supplied; whole days also label the axis. */
  time?: number;
};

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
