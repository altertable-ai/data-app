import {
  type CartesianChartItem,
  type CartesianChartProps,
} from './chart-data.ts';
import { ItemChart } from './ItemChart.tsx';

export type LineChartItem = CartesianChartItem;
export type LineChartProps<Row extends LineChartItem = LineChartItem> =
  CartesianChartProps<Row>;

/** One measure as a line over items with times, or over item labels.
 * @deprecated Use `<Chart>`, which reads rows directly and draws several series, comparisons, and callouts. */
export function LineChart<Row extends LineChartItem>(
  props: LineChartProps<Row>
) {
  return <ItemChart {...props} mark="line" />;
}
