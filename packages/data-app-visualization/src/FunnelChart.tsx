import { formatPercent } from '@altertable/data-app/format';
import { useMemo, type ReactNode } from 'react';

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
import { useShownItems } from './data-warnings.ts';
import type { ItemActions } from './ExplorationActionControl.tsx';
import { assertAuthoring } from './invariant.ts';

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
    /** Actions for a step. A sole action, or the one marked `primary`, runs on press. */
    itemActions?: ItemActions<FunnelChartStep>;
    /** More entries for a step's menu, after its actions and before copying. */
    menu?: (step: FunnelChartStep) => MenuSections;
    /** Draws the tooltip for a step; the chart places it. Render
     * `<ChartTooltipContent reading={reading} />` inside to extend it. */
    tooltip?: (reading: ChartReading<FunnelChartStep>) => ReactNode;
    /** @deprecated Ignored: the legend always highlights and hides series. */
    interactiveLegend?: boolean;
  };

type FunnelRow = { step: FunnelChartStep; index: number };

/** Conversion columns with previous-step drop-off, normalized to each series' first step.
 * The hatched portion above each column is what the step lost. Compose inside VisualizationWidget. */
export function FunnelChart({
  steps,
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
}: FunnelChartProps) {
  const formatValue = useMemo(() => formatterFor(valueFormat), [valueFormat]);
  const series = useShownItems(
    ariaLabel,
    'series',
    suppliedSeries,
    (item, unique) => {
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
      return unique(item.id);
    }
  );
  const ids = new Set<string>();
  for (const step of steps) {
    assertAuthoring(
      step.id.trim().length > 0 && !ids.has(step.id),
      'funnel step chart IDs must be nonblank and unique.'
    );
    ids.add(step.id);
  }
  const rows = useMemo(
    () => steps.map((step, index): FunnelRow => ({ step, index })),
    [steps]
  );
  const chartSeries = useMemo(
    () =>
      series.flatMap((item, position): ChartSeries<FunnelRow>[] => {
        const color = chartItemColor(item.id, position);
        const first = item.values[0] ?? 0;
        function count(index: number) {
          return item.values[index] ?? 0;
        }
        function share(value: number) {
          return first > 0 ? value / first : null;
        }
        return [
          {
            id: item.id,
            label: item.label,
            mark: 'bar',
            stack: item.id,
            color,
            value: row => share(count(row.index)),
            detail: row =>
              `${formatValue(count(row.index))} of ${withUnit(formatValue(first), first, unit)}`,
          },
          {
            id: `${item.id}:drop-off`,
            partOf: item.id,
            label: `${item.label} drop-off`,
            mark: 'bar',
            stack: item.id,
            hatched: true,
            color,
            value: row =>
              row.index === 0
                ? null
                : share(count(row.index - 1) - count(row.index)),
            detail: row =>
              row.index === 0
                ? null
                : `${formatValue(count(row.index - 1) - count(row.index))} of ${withUnit(formatValue(count(row.index - 1)), count(row.index - 1), unit)} left`,
          },
        ];
      }),
    [series, formatValue, unit]
  );
  const firstStep = steps[0];
  const lastStep = steps.at(-1);
  const plotted = useMemo((): ChartProps<FunnelRow>['series'] => {
    const [head, ...tail] = chartSeries;
    return head
      ? [head, ...tail]
      : [{ id: 'none', label: unitFor(unit), value: noValue }];
  }, [chartSeries, unit]);
  // Steps are unique by ID, not label: two steps may read the same.
  const stepLabel = useMemo(() => {
    const labels = new Map(steps.map(step => [step.id, step.label]));
    return (id: ChartXValue) => labels.get(String(id)) ?? String(id);
  }, [steps]);
  return (
    <div className={classNames('altertable-funnel-chart', className)}>
      {firstStep && lastStep && series.length > 0 && (
        <p className="altertable-funnel-path">
          {firstStep.label} → {lastStep.label}
          <FunnelConversion series={series} />
        </p>
      )}
      <Chart<FunnelRow>
        ariaLabel={ariaLabel}
        loading={loading}
        empty={empty}
        rows={series.length ? rows : []}
        x={stepId}
        xFormat={stepLabel}
        categorical
        valueFormat={RATIO}
        horizontalGrid={horizontalGrid}
        height={280}
        series={plotted}
        itemActions={itemActions && (row => itemActions(row.step))}
        menu={menu && (row => menu(row.step))}
        tooltip={
          tooltip && (reading => tooltip({ ...reading, row: reading.row.step }))
        }
      />
    </div>
  );
}

type FunnelConversionProps = { series: readonly FunnelChartSeries[] };

/** The share of each population that reached the last step. Beyond a few
 * populations, the range: the legend and readings name each one. */
function FunnelConversion({ series }: FunnelConversionProps) {
  const rates = series.map(item => {
    const first = item.values[0] ?? 0;
    return first > 0 ? (item.values.at(-1) ?? 0) / first : null;
  });
  if (series.length > 3) {
    const known = rates.filter(rate => rate !== null);
    return (
      <span className="altertable-funnel-summary">
        <strong>
          {known.length
            ? `${formatPercent(Math.min(...known))}–${formatPercent(Math.max(...known))}`
            : formatPercent(null)}
        </strong>{' '}
        converted across {series.length} populations
      </span>
    );
  }
  return series.map((item, index) => (
    <span key={item.id} className="altertable-funnel-summary">
      {series.length > 1 && `${item.label} `}
      <strong>{formatPercent(rates[index] ?? null)}</strong>
      {series.length === 1 && ' converted'}
    </span>
  ));
}

const RATIO = { kind: 'ratio' } as const;

function stepId(row: FunnelRow) {
  return row.step.id;
}

function noValue() {
  return null;
}
