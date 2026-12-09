import { formatNumber, formatPercent } from '@altertable/data-app/format';
import { Fragment, useMemo } from 'react';

import {
  type CountChartProps,
  type HorizontalGridProps,
} from './chart-data.ts';
import { useChartLegendFocus } from './chart-legend-interaction.tsx';
import { chartItemColor } from './chartColor.ts';
import { ChartLegend } from './ChartLegend.tsx';
import { classNames } from './classNames.ts';
import { ComposedChart } from './ComposedChart.tsx';
import {
  keepItems,
  uniqueIds,
  describeSkipped,
  useDataWarning,
} from './data-warnings.ts';
import { TooltipSurface } from './TooltipSurface.tsx';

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
    /** Disable legend hover and focus controls. */
    interactiveLegend?: boolean;
  };

type RetentionReading = {
  point: RetentionChartPoint;
  completePercent: number | null;
  incompletePercent: number | null;
  description: string;
};
type RetentionRow = {
  offset: number;
  label: string;
  readings: Map<string, RetentionReading>;
};

function createRetentionModel(
  series: readonly RetentionChartSeries[],
  unit: string,
  formatValue: (value: number) => string
) {
  const rowsByOffset = new Map<number, RetentionRow>();
  const cohorts = series.map((item, index) => {
    let previous: RetentionReading | undefined;
    const readings = [...item.points]
      .sort((a, b) => a.offset - b.offset)
      .map(point => {
        let row = rowsByOffset.get(point.offset);
        if (!row) {
          row = {
            offset: point.offset,
            label: point.label,
            readings: new Map(),
          };
          rowsByOffset.set(point.offset, row);
        }
        const percent = point.rate === null ? null : point.rate * 100;
        const reading: RetentionReading = {
          point,
          completePercent: point.incomplete ? null : percent,
          incompletePercent: point.incomplete ? percent : null,
          description:
            point.rate === null || point.retainedCount === null
              ? 'Not observed'
              : `${formatPercent(point.rate)} · ${formatValue(point.retainedCount)} / ${formatValue(item.cohortSize)} ${unit}${point.incomplete ? ' · Incomplete period' : ''}`,
        };
        // The dotted tail starts at the preceding supplied observation.
        if (point.incomplete && previous) {
          previous.incompletePercent =
            previous.completePercent ?? previous.incompletePercent;
        }
        row.readings.set(item.id, reading);
        previous = reading;
        return reading;
      });
    return {
      id: item.id,
      label: item.label,
      color: chartItemColor(item.id, index),
      readings,
    };
  });
  const rows = [...rowsByOffset.values()].sort((a, b) => a.offset - b.offset);
  return { rows, rowsByOffset, cohorts };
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
  formatValue = formatNumber,
  horizontalGrid = true,
  interactiveLegend = true,
}: RetentionChartProps) {
  const checked = useMemo(
    () => checkRetentionSeries(suppliedSeries),
    [suppliedSeries]
  );
  useDataWarning(ariaLabel, checked.warning, checked.hidden);
  const series = checked.items;
  const legendFocus = useChartLegendFocus(series.map(item => item.id));
  const { rows, rowsByOffset, cohorts } = createRetentionModel(
    series,
    unit,
    formatValue
  );
  return (
    <section
      className={classNames('altertable-retention-chart', className)}
      aria-label={ariaLabel}
    >
      {rows.length === 0 ? (
        <span>No data</span>
      ) : (
        <>
          <ComposedChart
            data={rows}
            ariaLabel={`${ariaLabel} plot`}
            horizontalGrid={horizontalGrid}
          >
            {horizontalGrid && <ComposedChart.CartesianGrid />}
            <ComposedChart.XAxis
              dataKey="offset"
              type="number"
              domain={[0, Math.max(1, rows.at(-1)?.offset ?? 0)]}
              ticks={rows.map(row => row.offset)}
              tickFormatter={value =>
                rowsByOffset.get(Number(value))?.label ?? ''
              }
            />
            <ComposedChart.YAxis
              domain={[0, 100]}
              width={42}
              tickFormatter={value => `${value}%`}
            />
            {cohorts.map(item => (
              <Fragment key={item.id}>
                <ComposedChart.Line
                  dataKey={(row: RetentionRow) =>
                    row.readings.get(item.id)?.completePercent ?? null
                  }
                  name={item.label}
                  stroke={item.color}
                  opacity={interactiveLegend ? legendFocus.opacity(item.id) : 1}
                  style={{
                    pointerEvents:
                      interactiveLegend && !legendFocus.visible(item.id)
                        ? 'none'
                        : undefined,
                  }}
                  connectNulls={false}
                />
                <ComposedChart.Line
                  dataKey={(row: RetentionRow) =>
                    row.readings.get(item.id)?.incompletePercent ?? null
                  }
                  name={item.label}
                  stroke={item.color}
                  opacity={interactiveLegend ? legendFocus.opacity(item.id) : 1}
                  style={{
                    pointerEvents:
                      interactiveLegend && !legendFocus.visible(item.id)
                        ? 'none'
                        : undefined,
                  }}
                  strokeDasharray="3 3"
                  dot={false}
                  activeDot={false}
                  connectNulls={false}
                />
              </Fragment>
            ))}
            <ComposedChart.Tooltip
              filterNull={false}
              content={({ active, label }) => {
                const row =
                  typeof label === 'number'
                    ? rowsByOffset.get(label)
                    : undefined;
                if (!active || !row) return null;
                return (
                  <TooltipSurface data-variant="chart" role="tooltip">
                    <strong>{row.label}</strong>
                    {cohorts.map(item => {
                      const reading = row.readings.get(item.id);
                      if (
                        !reading ||
                        (interactiveLegend && !legendFocus.visible(item.id))
                      )
                        return null;
                      return (
                        <span key={item.id}>
                          {item.label}: {reading.description}
                        </span>
                      );
                    })}
                  </TooltipSurface>
                );
              }}
            />
          </ComposedChart>
          <ChartLegend aria-label={`${ariaLabel} cohorts`}>
            {cohorts.map(item => (
              <ChartLegend.Item
                key={item.id}
                data-legend-muted={
                  (interactiveLegend &&
                    legendFocus.hoveredId &&
                    (!legendFocus.focusedIds ||
                      legendFocus.focusedIds.has(legendFocus.hoveredId)) &&
                    legendFocus.hoveredId !== item.id) ||
                  undefined
                }
                data-legend-excluded={
                  (interactiveLegend && !legendFocus.visible(item.id)) ||
                  undefined
                }
              >
                {interactiveLegend && cohorts.length > 1 ? (
                  <button
                    type="button"
                    data-atbl-control="action"
                    data-atbl-focus="ring"
                    className="altertable-chart-legend-action"
                    aria-pressed={!!legendFocus.focusedIds?.has(item.id)}
                    onPointerEnter={() => legendFocus.setHoveredId(item.id)}
                    onPointerLeave={() => legendFocus.setHoveredId(null)}
                    onFocus={() => legendFocus.setHoveredId(item.id)}
                    onBlur={() => legendFocus.setHoveredId(null)}
                    onClick={() => legendFocus.toggle(item.id)}
                  >
                    <ChartLegend.Marker kind="square" color={item.color} />
                    <ChartLegend.Label>{item.label}</ChartLegend.Label>
                  </button>
                ) : (
                  <>
                    <ChartLegend.Marker kind="square" color={item.color} />
                    <ChartLegend.Label>{item.label}</ChartLegend.Label>
                  </>
                )}
              </ChartLegend.Item>
            ))}
          </ChartLegend>
          <ul
            className="altertable-sr-only"
            aria-label={`${ariaLabel} readings`}
          >
            {cohorts.map(item => (
              <li key={item.id}>
                {item.label}
                {item.readings.map(reading => (
                  <span key={reading.point.offset}>
                    {' '}
                    · {reading.point.label}: {reading.description}
                  </span>
                ))}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
