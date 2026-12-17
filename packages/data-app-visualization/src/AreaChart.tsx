import {
  type CartesianChartItem,
  type CartesianChartProps,
} from './chart-data.ts';
import { ItemChart } from './ItemChart.tsx';

export type AreaChartItem = CartesianChartItem;
export type AreaChartProps<Row extends AreaChartItem = AreaChartItem> =
  CartesianChartProps<Row>;

/** One measure filled to zero over items with times, or over item labels.
 * @deprecated Use `<Chart>` with `mark: 'area'`, which reads rows directly and draws several series, comparisons, and callouts. */
export function AreaChart<Row extends AreaChartItem>(
  props: AreaChartProps<Row>
) {
  return <ItemChart {...props} mark="area" />;
}
