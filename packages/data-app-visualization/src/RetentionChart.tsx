import { useCallback, useMemo, type ReactNode } from 'react';

import type { MenuSections } from './action-menu.tsx';
import {
  type CountChartProps,
  type HorizontalGridProps,
} from './chart-data.ts';
import {
  formatterFor,
  type ChartSeries,
  type ChartXValue,
} from './chart-model.ts';
import type { ChartReading } from './chart-reading.tsx';
import { unitFor, withUnit } from './chart-unit.ts';
import { Chart, type ChartProps } from './Chart.tsx';
import { chartItemColor } from './chartColor.ts';
import { classNames } from './classNames.ts';
import {
  keepItems,
  uniqueIds,
  describeSkipped,
  useDataWarning,
} from './data-warnings.ts';
import type { ItemActions } from './ExplorationActionControl.tsx';

export type RetentionChartPoint = {
  /** Nonnegative integer, unique per series; uneven offsets retain their distance. */
  offset: number;
  /** Must agree across series for the same offset. */
  label: string;
  /** Observed retention fraction in [0, 1], or null for an unobserved period. */
  rate: number | null;
  /** Finite count in [0, cohortSize]; null exactly when rate is null. */
  retainedCount: number | null;
  /** Observed but still accumulating; drawn as a dotted tail. */
  incomplete?: boolean;
};
export type RetentionChartSeries = {
  /** Unique, nonblank cohort or segment ID. */
  id: string;
  label: string;
  /** Finite, nonnegative starting population. */
  cohortSize: number;
  /** Points that break these contracts are skipped and reported as diagnostic warnings. */
  points: readonly RetentionChartPoint[];
};
export type RetentionChartProps = CountChartProps &
  HorizontalGridProps & {
    series: readonly RetentionChartSeries[];
    /** Actions for a period. A sole action, or the one marked `primary`, runs on press. */
    itemActions?: ItemActions<RetentionChartPeriod>;
    /** More entries for a period's menu, after its actions and before copying. */
    menu?: (period: RetentionChartPeriod) => MenuSections;
    /** Draws the tooltip for a period; the chart places it. Render
     * `<ChartTooltipContent reading={reading} />` inside to extend it. */
    tooltip?: (reading: ChartReading<RetentionChartPeriod>) => ReactNode;
    /** @deprecated Ignored: the legend always highlights and hides cohorts. */
    interactiveLegend?: boolean;
  };

/** One period since the cohorts started, such as "Week 2". */
export type RetentionChartPeriod = { offset: number; label: string };

type RetentionRow = RetentionChartPeriod & {
  points: Map<string, RetentionChartPoint>;
};

/** One row per offset, holding each cohort's point there. */
function retentionRows(series: readonly RetentionChartSeries[]) {
  const rows = new Map<number, RetentionRow>();
  for (const item of series)
    for (const point of item.points) {
      let row = rows.get(point.offset);
      if (!row) {
        row = { offset: point.offset, label: point.label, points: new Map() };
        rows.set(point.offset, row);
      }
      row.points.set(item.id, point);
    }
  return [...rows.values()];
}

/** Skip cohorts and periods the chart cannot draw. */
function checkRetentionSeries(series: readonly RetentionChartSeries[]) {
  const id = uniqueIds();
  const labels = new Map<number, string>();
  const points = new Map<string, number>();
  let pointCount = 0;
  const checked = keepItems('series', series, item => {
    if (!Number.isFinite(item.cohortSize) || item.cohortSize < 0)
      return 'without a finite, nonnegative cohort size';
    return id(item.id);
  });
  const items = checked.items.map(item => {
    const offsets = new Set<number>();
    pointCount += item.points.length;
    const kept = keepItems('points', item.points, point => {
      if (
        !Number.isSafeInteger(point.offset) ||
        point.offset < 0 ||
        offsets.has(point.offset)
      )
        return 'without a unique, nonnegative integer offset';
      if (
        point.rate !== null &&
        !(Number.isFinite(point.rate) && point.rate >= 0 && point.rate <= 1)
      )
        return 'with a rate outside 0 to 1';
      if ((point.rate === null) !== (point.retainedCount === null))
        return 'with only one of rate and count observed';
      if (
        point.retainedCount !== null &&
        !(
          Number.isFinite(point.retainedCount) &&
          point.retainedCount >= 0 &&
          point.retainedCount <= item.cohortSize
        )
      )
        return 'with a count outside 0 to the cohort size';
      const label = labels.get(point.offset) ?? point.label;
      if (label !== point.label)
        return 'with a label that differs for the same offset';
      labels.set(point.offset, label);
      offsets.add(point.offset);
      return undefined;
    });
    if (!kept.warning) return item;
    // Collect point reasons across series into one summary.
    for (const [reason, count] of kept.skipped)
      points.set(reason, (points.get(reason) ?? 0) + count);
    return { ...item, points: kept.items };
  });
  const warning =
    [checked.warning, describeSkipped('points', pointCount, points)]
      .filter(Boolean)
      .join(' ') || undefined;
  let hidden = series.length - checked.items.length;
  for (const count of points.values()) hidden += count;
  return { items: warning ? items : series, warning, hidden };
}

/** Query-defined retention curves with count inspection and dotted incomplete periods.
 * Rates are not recomputed from counts. Compose inside VisualizationWidget. */
export function RetentionChart({
  series: suppliedSeries,
  unit,
  ariaLabel,
  className,
  valueFormat,
  horizontalGrid,
  itemActions,
  menu,
  tooltip,
  loading,
  empty,
}: RetentionChartProps) {
  const formatValue = useMemo(() => formatterFor(valueFormat), [valueFormat]);
  const checked = useMemo(
    () => checkRetentionSeries(suppliedSeries),
    [suppliedSeries]
  );
  useDataWarning(ariaLabel, checked.warning, checked.hidden);
  const series = checked.items;
  const rows = useMemo(() => retentionRows(series), [series]);
  const labels = useMemo(
    () => new Map(rows.map(row => [row.offset, row.label])),
    [rows]
  );
  const chartSeries = useMemo(
    () =>
      series.map((item, index): ChartSeries<RetentionRow> => ({
        id: item.id,
        label: item.label,
        color: chartItemColor(item.id, index),
        value: row => row.points.get(item.id)?.rate,
        partial: row => row.points.get(item.id)?.incomplete === true,
        detail: row => {
          const count = row.points.get(item.id)?.retainedCount;
          return count == null
            ? 'Not observed'
            : `${formatValue(count)} / ${withUnit(formatValue(item.cohortSize), item.cohortSize, unit)}`;
        },
      })),
    [series, formatValue, unit]
  );
  const plotted = useMemo((): ChartProps<RetentionRow>['series'] => {
    const [first, ...rest] = chartSeries;
    return first
      ? [first, ...rest]
      : [{ id: 'none', label: unitFor(unit), value: noValue }];
  }, [chartSeries, unit]);
  const offsetLabel = useCallback(
    (offset: ChartXValue) => labels.get(Number(offset)) ?? String(offset),
    [labels]
  );
  return (
    <Chart<RetentionRow>
      className={classNames('altertable-retention-chart', className)}
      ariaLabel={ariaLabel}
      loading={loading}
      empty={empty}
      rows={rows}
      x={retentionOffset}
      xFormat={offsetLabel}
      valueFormat={RATIO}
      horizontalGrid={horizontalGrid}
      series={plotted}
      itemActions={itemActions && (row => itemActions(period(row)))}
      menu={menu && (row => menu(period(row)))}
      tooltip={
        tooltip &&
        (reading => tooltip({ ...reading, row: period(reading.row) }))
      }
    />
  );
}

const RATIO = { kind: 'ratio' } as const;

function period({ offset, label }: RetentionRow): RetentionChartPeriod {
  return { offset, label };
}

function retentionOffset(row: RetentionRow) {
  return row.offset;
}

function noValue() {
  return null;
}
