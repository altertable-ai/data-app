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
import { useAuthoringWarning, useShownItems } from './data-warnings.ts';
import type { ItemActions } from './ExplorationActionControl.tsx';
import { assertAuthoring } from './invariant.ts';
import { fieldReader, type RowField } from './row-field.ts';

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
/** Rows of a funnel query, one per step, or per step and group. */
type FunnelChartRowsInput<Row> = {
  rows: readonly Row[];
  /** A step's ID; steps follow the order rows first name them. */
  id: RowField<Row, string>;
  /** Names a step. Defaults to `id`. */
  label?: RowField<Row, string>;
  /** How many reached the step. */
  value: RowField<Row, number>;
  /** The population a row counts, such as a plan; each group draws its own
   * columns. Without it, the rows make one funnel. */
  group?: RowField<Row, string>;
  /** Names a group in the legend and readings. Defaults to `group`. */
  groupLabel?: RowField<Row, string>;
  steps?: never;
  series?: never;
};

type FunnelChartSeriesInput = {
  /** @deprecated Pass `rows` with field names, as every chart takes them. */
  steps: readonly FunnelChartStep[];
  /** @deprecated Pass `rows` with field names, as every chart takes them. */
  series: readonly FunnelChartSeries[];
  rows?: never;
};

export type FunnelChartProps<Row = unknown> = CountChartProps &
  HorizontalGridProps &
  (FunnelChartRowsInput<Row> | FunnelChartSeriesInput) & {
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
export function FunnelChart<Row>(props: FunnelChartProps<Row>) {
  const {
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
  } = props;
  const { steps, series: suppliedSeries } = useFunnelInput(props);
  useAuthoringWarning(
    ariaLabel,
    props.rows === undefined
      ? 'FunnelChart steps and series are deprecated. Pass rows with field names.'
      : undefined
  );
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

/** The steps and populations to draw: from `rows`, or the deprecated
 * `steps` and `series`. */
function useFunnelInput<Row>(props: FunnelChartProps<Row>) {
  // Either input's fields, read once so the memo can depend on each.
  const input: Partial<Omit<FunnelChartRowsInput<Row>, 'steps' | 'series'>> &
    Partial<Omit<FunnelChartSeriesInput, 'rows'>> = props;
  const { rows, steps, series, id, label, value, group, groupLabel } = input;
  const unit = props.unit;
  return useMemo(
    () =>
      rows === undefined
        ? { steps: steps ?? [], series: series ?? [] }
        : funnelFromRows(
            {
              rows,
              id,
              label,
              value,
              group,
              groupLabel,
            } as FunnelChartRowsInput<Row>,
            unitFor(unit)
          ),
    [rows, steps, series, id, label, value, group, groupLabel, unit]
  );
}

/** Steps in the order rows first name them, and one population per group,
 * counting zero at a step it has no row for. */
function funnelFromRows<Row>(
  input: FunnelChartRowsInput<Row>,
  unitLabel: string
) {
  const readId = fieldReader(input.id);
  const readLabel = input.label ? fieldReader(input.label) : readId;
  const readValue = fieldReader(input.value);
  const readGroup = input.group ? fieldReader(input.group) : () => unitLabel;
  const readGroupLabel = input.groupLabel
    ? fieldReader(input.groupLabel)
    : readGroup;
  const steps = new Map<string, FunnelChartStep>();
  const groups = new Map<
    string,
    { label: string; counts: Map<string, number> }
  >();
  for (const row of input.rows) {
    const id = readId(row);
    if (!steps.has(id)) steps.set(id, { id, label: readLabel(row) });
    const key = readGroup(row);
    let group = groups.get(key);
    if (!group) {
      group = { label: readGroupLabel(row), counts: new Map() };
      groups.set(key, group);
    }
    group.counts.set(id, readValue(row));
  }
  const ids = [...steps.keys()];
  return {
    steps: [...steps.values()],
    series: [...groups].map(([id, group]): FunnelChartSeries => ({
      id,
      label: group.label,
      values: ids.map(step => group.counts.get(step) ?? 0),
    })),
  };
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
