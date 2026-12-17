import type { MetricFormat } from '@altertable/data-app/format';

import {
  useValueChartItems,
  type CartesianChartItem,
  type CartesianChartProps,
} from './chart-data.ts';
import { Chart } from './Chart.tsx';

type ItemChartProps<Row extends CartesianChartItem> =
  CartesianChartProps<Row> & {
    mark: 'line' | 'area' | 'bar';
    valueFormat?: MetricFormat;
  };

/** Draws one series of `{ id, label, value, time? }` items with `<Chart>`, for
 * the item-based charts that predate it. Items with times share a time axis. */
export function ItemChart<Row extends CartesianChartItem>({
  items: suppliedItems,
  mark,
  unit,
  ariaLabel,
  formatValue,
  valueFormat,
  itemActions,
  cursorGroup,
  horizontalGrid,
  loading,
  empty,
}: ItemChartProps<Row>) {
  const items = useValueChartItems(mark, ariaLabel, suppliedItems);
  function value(item: Row) {
    return item.value;
  }
  // Each branch narrows `mark` to one member of the series union.
  const series =
    mark === 'line'
      ? ({ id: 'value', label: unit, unit, mark, value } as const)
      : ({ id: 'value', label: unit, unit, mark, value } as const);
  const timed = items.every(
    item => item.time !== undefined && Number.isFinite(item.time)
  );
  return (
    <Chart
      ariaLabel={ariaLabel}
      loading={loading}
      empty={empty}
      rows={items}
      x={item =>
        timed && item.time !== undefined ? new Date(item.time) : item.label
      }
      valueFormat={formatValue ?? valueFormat}
      link={cursorGroup}
      horizontalGrid={horizontalGrid}
      itemActions={itemActions}
      series={[series]}
    />
  );
}
