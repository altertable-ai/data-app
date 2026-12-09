import { formatNumber, formatPercent } from '@altertable/data-app/format';
import { KEY_SEPARATOR } from '@altertable/data-app/internal';
import { assertAuthoring, invariant } from '@altertable/data-app/internal';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';

import {
  type CountChartProps,
  type HorizontalGridProps,
} from './chart-data.ts';
import { useChartLegendFocus } from './chart-legend-interaction.tsx';
import { ChartTooltipContent } from './chart-primitives.tsx';
import { chartItemColor } from './chartColor.ts';
import { ChartLegend } from './ChartLegend.tsx';
import { classNames } from './classNames.ts';
import { ComposedChart } from './ComposedChart.tsx';
import { checkData, idCheck, useDataWarning } from './data-warnings.ts';
import { useSvgId } from './useSvgId.ts';

/** Ordered step with a unique, nonblank ID. */
export type FunnelChartStep = { id: string; label: string };
export type FunnelChartSeries = {
  /** Unique, nonblank population ID. */
  id: string;
  label: string;
  /** Finite, nonnegative counts aligned with steps and nonincreasing.
   * Other series are skipped and reported as diagnostic warnings. */
  values: readonly number[];
};
export type FunnelChartProps = CountChartProps &
  HorizontalGridProps & {
    steps: readonly FunnelChartStep[];
    series: readonly FunnelChartSeries[];
    /** Disable legend hover and focus controls. */
    interactiveLegend?: boolean;
  };

type FunnelPopulation = {
  id: string;
  label: string;
  color: string;
  hatchId: string;
};
type FunnelReading = {
  population: FunnelPopulation;
  current: number;
  previous: number;
  dropped: number;
  conversion: number | null;
  dropOff: number | null;
  conversionPercent: number;
  dropOffPercent: number;
};
type FunnelRow = {
  id: string;
  label: string;
  index: number;
  readings: ReadonlyMap<string, FunnelReading>;
};

function createFunnelModel(
  steps: readonly FunnelChartStep[],
  series: readonly FunnelChartSeries[],
  chartId: string
) {
  const ids = new Set<string>();
  for (const step of steps) {
    assertAuthoring(
      step.id.trim().length > 0 && !ids.has(step.id),
      'funnel step chart IDs must be nonblank and unique.'
    );
    ids.add(step.id);
  }
  const seriesPopulations = series.map((item, index) => ({
    values: item.values,
    population: {
      id: item.id,
      label: item.label,
      color: chartItemColor(item.id, index),
      hatchId: [chartId, 'hatch', index].join('-'),
    } satisfies FunnelPopulation,
  }));
  const populations = seriesPopulations.map(({ population }) => population);
  const rows: FunnelRow[] = steps.map((step, index) => ({
    id: step.id,
    label: step.label,
    index,
    readings: new Map(
      seriesPopulations.map(({ values, population }) => {
        const first = values[0] ?? 0;
        const current = values[index];
        const previous = values[Math.max(0, index - 1)];
        invariant(
          current !== undefined && previous !== undefined,
          'Checked series have one count per step.'
        );
        const dropped = previous - current;
        const conversion = first > 0 ? current / first : null;
        const dropOff = first > 0 ? dropped / first : null;
        return [
          population.id,
          {
            population,
            current,
            previous,
            dropped,
            conversion,
            dropOff,
            conversionPercent: (conversion ?? 0) * 100,
            dropOffPercent: (dropOff ?? (index === 0 ? 1 : 0)) * 100,
          },
        ];
      })
    ),
  }));
  return { populations, rows };
}

/** Conversion columns with previous-step drop-off, normalized to each series' first step.
 * Owns series highlighting and portion-specific inspection; compose inside VisualizationWidget. */
export function FunnelChart({
  steps,
  series: suppliedSeries,
  unit,
  ariaLabel,
  className,
  formatValue = formatNumber,
  horizontalGrid = true,
  interactiveLegend = true,
}: FunnelChartProps) {
  const checked = useMemo(() => {
    const id = idCheck();
    return checkData('series', suppliedSeries, item => {
      if (item.values.length !== steps.length)
        return 'with counts that do not match the steps';
      if (item.values.some(value => !Number.isFinite(value) || value < 0))
        return 'without finite, nonnegative counts';
      if (
        item.values.some(
          (value, index) => value > (item.values[index - 1] ?? value)
        )
      )
        return 'with counts that increase between steps';
      return id(item.id);
    });
  }, [steps.length, suppliedSeries]);
  useDataWarning(
    ariaLabel,
    checked.warning,
    suppliedSeries.length - checked.items.length
  );
  const series = checked.warning ? checked.items : suppliedSeries;
  const legendFocus = useChartLegendFocus(series.map(item => item.id));
  const chartId = useSvgId();
  const [highlighted, setHighlighted] = useState<{
    id: string;
    conversion: boolean;
    step: number;
  } | null>(null);
  const clearTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function cancelClear() {
    if (clearTimer.current !== null) clearTimeout(clearTimer.current);
    clearTimer.current = null;
  }
  useEffect(() => cancelClear, []);
  function highlight(id: string, conversion: boolean, step: number) {
    cancelClear();
    setHighlighted({ id, conversion, step });
  }
  function clearHighlight() {
    cancelClear();
    setHighlighted(null);
  }
  function scheduleClear() {
    cancelClear();
    clearTimer.current = setTimeout(() => setHighlighted(null), 100);
  }
  const { populations, rows } = createFunnelModel(steps, series, chartId);
  const firstStep = steps[0];
  const lastStep = steps.at(-1);
  return (
    <section
      className={classNames('altertable-funnel-chart', className)}
      aria-label={ariaLabel}
      onKeyDownCapture={clearHighlight}
    >
      {!firstStep || !lastStep || series.length === 0 ? (
        <span>No data</span>
      ) : (
        <>
          <div className="altertable-funnel-header">
            <ChartLegend aria-label="Funnel series" layout="single-row">
              {populations.map(item => (
                <ChartLegend.Item
                  key={item.id}
                  className="altertable-funnel-summary-item"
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
                  {interactiveLegend && populations.length > 1 ? (
                    <button
                      type="button"
                      data-atbl-control="action"
                      data-atbl-focus="ring"
                      className="altertable-chart-legend-action altertable-funnel-legend-button"
                      aria-pressed={!!legendFocus.focusedIds?.has(item.id)}
                      onPointerEnter={() => legendFocus.setHoveredId(item.id)}
                      onPointerLeave={() => legendFocus.setHoveredId(null)}
                      onFocus={() => legendFocus.setHoveredId(item.id)}
                      onBlur={() => legendFocus.setHoveredId(null)}
                      onClick={() => legendFocus.toggle(item.id)}
                    >
                      <span className="altertable-funnel-series-label">
                        <ChartLegend.Marker kind="square" color={item.color} />
                        <ChartLegend.Label>{item.label}</ChartLegend.Label>
                      </span>
                      <strong className="altertable-funnel-series-value">
                        {formatPercent(
                          rows.at(-1)?.readings.get(item.id)?.conversion ?? null
                        )}
                      </strong>
                    </button>
                  ) : (
                    <span className="altertable-funnel-series-label">
                      <ChartLegend.Marker kind="square" color={item.color} />
                      <ChartLegend.Label>{item.label}</ChartLegend.Label>
                    </span>
                  )}
                  {(!interactiveLegend || populations.length <= 1) && (
                    <strong className="altertable-funnel-series-value">
                      {formatPercent(
                        rows.at(-1)?.readings.get(item.id)?.conversion ?? null
                      )}
                    </strong>
                  )}
                </ChartLegend.Item>
              ))}
            </ChartLegend>
            <p className="altertable-funnel-path">
              {firstStep.label} → {lastStep.label}
            </p>
          </div>
          <div className="altertable-funnel-scroll">
            <div
              style={{
                minWidth: steps.length * Math.max(96, series.length * 40),
              }}
            >
              <ComposedChart
                data={rows}
                ariaLabel={`${ariaLabel} plot`}
                horizontalGrid={horizontalGrid}
                height={300}
                barCategoryGap="4%"
                barGap={1}
                onMouseLeave={clearHighlight}
              >
                {horizontalGrid && <ComposedChart.CartesianGrid />}
                <ComposedChart.XAxis dataKey="label" interval={0} height={48} />
                <ComposedChart.YAxis
                  domain={[0, 100]}
                  width={42}
                  tickFormatter={value => formatPercent(value / 100)}
                />
                <defs>
                  {populations.map(item => (
                    <pattern
                      key={item.id}
                      id={item.hatchId}
                      patternUnits="userSpaceOnUse"
                      width="6"
                      height="6"
                      patternTransform="rotate(45)"
                    >
                      <rect
                        width="8"
                        height="8"
                        fill={item.color}
                        fillOpacity={0.16}
                      />
                      <line
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="8"
                        stroke={item.color}
                        strokeOpacity={0.4}
                        strokeWidth="2"
                      />
                    </pattern>
                  ))}
                </defs>
                {populations.map(item => (
                  <Fragment key={item.id}>
                    <ComposedChart.Bar
                      dataKey={(row: FunnelRow) =>
                        row.readings.get(item.id)?.conversionPercent ?? 0
                      }
                      name={item.label}
                      stackId={item.id}
                      fill={item.color}
                      radius={0}
                      maxBarSize={undefined}
                      activeBar={false}
                      minPointSize={0}
                      style={{
                        pointerEvents:
                          interactiveLegend && !legendFocus.visible(item.id)
                            ? 'none'
                            : undefined,
                      }}
                      opacity={
                        interactiveLegend
                          ? legendFocus.opacity(item.id) *
                            (!highlighted || highlighted.id === item.id
                              ? 1
                              : 0.2)
                          : !highlighted || highlighted.id === item.id
                            ? 1
                            : 0.2
                      }
                      onMouseEnter={bar =>
                        highlight(item.id, true, bar.payload.index)
                      }
                      onMouseLeave={scheduleClear}
                      onClick={bar =>
                        highlight(item.id, true, bar.payload.index)
                      }
                    />
                    <ComposedChart.Bar
                      dataKey={(row: FunnelRow) =>
                        row.readings.get(item.id)?.dropOffPercent ?? 0
                      }
                      name={`${item.label} drop-off`}
                      stackId={item.id}
                      fill={`url(#${item.hatchId})`}
                      style={{
                        pointerEvents:
                          interactiveLegend && !legendFocus.visible(item.id)
                            ? 'none'
                            : undefined,
                      }}
                      opacity={
                        interactiveLegend
                          ? legendFocus.opacity(item.id) *
                            (!highlighted || highlighted.id === item.id
                              ? 1
                              : 0.2)
                          : !highlighted || highlighted.id === item.id
                            ? 1
                            : 0.2
                      }
                      onMouseEnter={bar =>
                        highlight(item.id, false, bar.payload.index)
                      }
                      onMouseLeave={scheduleClear}
                      onClick={bar =>
                        highlight(item.id, false, bar.payload.index)
                      }
                      radius={0}
                      maxBarSize={undefined}
                      activeBar={false}
                    />
                  </Fragment>
                ))}
                <ComposedChart.Tooltip
                  content={({ active, activeIndex }) => {
                    const row =
                      activeIndex == null
                        ? undefined
                        : rows[Number(activeIndex)];
                    if (!active || !row) return null;
                    const tooltipItems = [...row.readings.values()]
                      .filter(
                        value =>
                          (!interactiveLegend ||
                            legendFocus.visible(value.population.id)) &&
                          (!highlighted ||
                            highlighted.step !== row.index ||
                            value.population.id === highlighted.id)
                      )
                      .flatMap(value => {
                        const item = value.population;
                        const selected = highlighted?.step === row.index;
                        const readings = selected
                          ? [highlighted.conversion]
                          : [true, false];
                        return readings.map(conversion => {
                          const key = [
                            item.id,
                            conversion ? 'conversion' : 'drop-off',
                          ].join(KEY_SEPARATOR);
                          return {
                            name: item.label,
                            graphicalItemId: key,
                            dataKey: key,
                            color: item.color,
                            value:
                              (conversion ? value.conversion : value.dropOff) ??
                              0,
                            formatter: () => (
                              <>
                                {formatPercent(
                                  conversion ? value.conversion : value.dropOff
                                )}{' '}
                                {conversion ? 'conversion' : 'drop-off'}
                                <span className="altertable-funnel-tooltip-detail">
                                  {formatValue(
                                    conversion ? value.current : value.dropped
                                  )}{' '}
                                  of {formatValue(value.previous)} {unit}
                                </span>
                              </>
                            ),
                          };
                        });
                      });
                    return (
                      <ChartTooltipContent
                        active
                        label={row.label}
                        payload={tooltipItems}
                      />
                    );
                  }}
                />
              </ComposedChart>
            </div>
          </div>
          <ul className="altertable-sr-only">
            {rows.map(row => (
              <li key={row.id}>
                {row.label}
                {[...row.readings.values()].map(value => (
                  <span key={value.population.id}>
                    {' '}
                    · {value.population.label}: {formatValue(value.current)}{' '}
                    {unit}, {formatPercent(value.conversion)} conversion,{' '}
                    {formatValue(value.dropped)} dropped off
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
