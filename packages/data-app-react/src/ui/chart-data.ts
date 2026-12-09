import { useMemo } from 'react';

import { checkData, idCheck, useDataWarning } from './data-warnings.ts';
import type { ItemActions } from './ExplorationActionControl.tsx';
import type { ChartCursorGroup } from './use-chart-cursor-group.tsx';

/** Match Recharts data keys, including nested paths and literal dotted keys. */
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
  /** Optional timestamp in epoch milliseconds for cursor linking. Omit for category samples. */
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
export type ValueChartProps<Row extends ChartItem = ChartItem> = {
  /** Ordered samples. Items with blank or repeated IDs or values the chart cannot draw are skipped and reported as diagnostic warnings. */
  items: readonly Row[];
  /** Actions available for each displayed item. Domain fields remain available to this callback. */
  itemActions?: ItemActions<Row>;
  unit: string;
  ariaLabel: string;
  formatValue?: (value: number) => string;
};

export type CountChartProps = {
  /** Accessible measure and scope description. */
  ariaLabel: string;
  /** Population unit, such as users or sessions. */
  unit: string;
  /** Formats counts; rates use percentage formatting. */
  formatValue?: (value: number) => string;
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
  const checked = useMemo(() => {
    const id = idCheck();
    return checkData('items', items, item => {
      if (!Number.isFinite(item.value)) return 'with a non-finite value';
      if ((kind === 'bar' || kind === 'pie') && item.value < 0)
        return 'with a negative value';
      return id(item.id);
    });
  }, [kind, items]);
  useDataWarning(
    ariaLabel,
    checked.warning,
    items.length - checked.items.length
  );
  return checked.warning ? checked.items : items;
}

export function useScatterChartItems(
  ariaLabel: string,
  items: readonly ScatterChartItem[]
): readonly ScatterChartItem[] {
  const checked = useMemo(() => {
    const id = idCheck();
    return checkData('items', items, item =>
      Number.isFinite(item.x) && Number.isFinite(item.y)
        ? id(item.id)
        : 'with a non-finite value'
    );
  }, [items]);
  useDataWarning(
    ariaLabel,
    checked.warning,
    items.length - checked.items.length
  );
  return checked.warning ? checked.items : items;
}
