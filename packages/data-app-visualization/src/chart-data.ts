import type { ChartValueFormat } from './chart-model.ts';
import type { ChartUnit } from './chart-unit.ts';
import { hasLabel, useShownItems } from './data-warnings.ts';
import type { ItemActions } from './ExplorationActionControl.tsx';
import type { DataStateProps } from './Placeholder.tsx';
import type { ChartCursorGroup } from './use-chart-cursor-group.tsx';

/** Read a data key: a property, else a nested path such as `a.b` or `a[0]`. */
export function chartField(row: unknown, key: string | number): unknown {
  if (row == null || typeof row !== 'object') return undefined;
  if (key in row) return (row as Record<string | number, unknown>)[key];
  return String(key)
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .reduce<unknown>(
      (value, part) =>
        value != null && typeof value === 'object'
          ? (value as Record<string, unknown>)[part]
          : undefined,
      row
    );
}

/** Ordered category or time-series sample. IDs are unique and nonblank; values are finite. */
export type ChartItem = { id: string; label: string; value: number };
export type CartesianChartItem = ChartItem & {
  /** Optional timestamp in epoch milliseconds for cursor linking; whole days also label the axis, naming the month at both ends and where it changes. Omit for category samples. */
  time?: number;
};
export type HorizontalGridProps = {
  /** Draw horizontal grid lines behind the plotted values. */
  horizontalGrid?: boolean;
};
export type CartesianChartProps<Row extends CartesianChartItem> =
  ValueChartProps<Row> &
    HorizontalGridProps & {
      /** Share mouse-hover timestamps with charts receiving the same handle. Matches each item's time exactly. */
      cursorGroup?: ChartCursorGroup;
    };
type ValueChartProps<Row extends ChartItem = ChartItem> = DataStateProps & {
  /** Ordered samples. Items with blank or repeated IDs or values the chart cannot draw are skipped and reported as diagnostic warnings. */
  items: readonly Row[];
  /** Actions available for each displayed item. Domain fields remain available to this callback. */
  itemActions?: ItemActions<Row>;
  unit: string;
  ariaLabel: string;
  formatValue?: (value: number) => string;
};

export type CountChartProps = DataStateProps & {
  /** Accessible measure and scope description. */
  ariaLabel: string;
  /** Population unit, such as users or sessions. */
  unit: ChartUnit;
  /** Formats counts; rates use percentage formatting. */
  valueFormat?: ChartValueFormat;
  className?: string;
};

/** Independent observation on two finite numeric axes. */
export type ScatterChartItem = {
  id: string;
  label: string;
  x: number;
  y: number;
};
type ValueChartKind = 'bar' | 'line' | 'area' | 'pie';

/** Skip items that cannot be drawn and report them as a data warning. */
export function useValueChartItems<Row extends ChartItem>(
  kind: ValueChartKind,
  ariaLabel: string,
  items: readonly Row[]
): readonly Row[] {
  return useShownItems(ariaLabel, 'items', items, (item, unique) => {
    if (!hasLabel(item.label)) return 'with a blank label';
    if (!Number.isFinite(item.value)) return 'with a non-finite value';
    if ((kind === 'bar' || kind === 'pie') && item.value < 0)
      return 'with a negative value';
    return unique(item.id);
  });
}

export function useScatterChartItems<Row extends ScatterChartItem>(
  ariaLabel: string,
  items: readonly Row[]
): readonly Row[] {
  return useShownItems(ariaLabel, 'items', items, (item, unique) =>
    !hasLabel(item.label)
      ? 'with a blank label'
      : Number.isFinite(item.x) && Number.isFinite(item.y)
        ? unique(item.id)
        : 'with a non-finite value'
  );
}
