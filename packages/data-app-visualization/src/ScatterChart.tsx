import { numberFormat } from '@altertable/data-app/format';
import {
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type KeyboardEvent,
  type ReactNode,
} from 'react';

import type { MenuSections } from './action-menu.tsx';
import { useScatterChartItems } from './chart-data.ts';
import { groupColor, groupColors, groupItems } from './chart-groups.tsx';
import { formatterFor, valueTicks } from './chart-model.ts';
import {
  sampleAt,
  sampleElement,
  sampleProps,
} from './chart-sample-window.tsx';
import { unitFor, withUnit, type ChartUnit } from './chart-unit.ts';
import { ChartLegend } from './ChartLegend.tsx';
import { ChartTooltip } from './ChartTooltip.tsx';
import { classNames } from './classNames.ts';
import { hasLabel } from './data-warnings.ts';
import type { ItemActions } from './ExplorationActionControl.tsx';
import { useItemMenu } from './item-menu.tsx';
import { Placeholder, type DataStateProps } from './Placeholder.tsx';
import { fieldReader } from './row-field.ts';
import type { SharedProps, SpecProps } from './visualization-props.ts';

export type ScatterChartProps<Row> = DataStateProps &
  SharedProps<Row, SpecProps<'scatter'>> & {
    ariaLabel: string;
    /** Actions for a point. A sole action, or the one marked `primary`, runs on
     * press; every point also has a menu that copies it and every point. */
    itemActions?: ItemActions<Row>;
    /** More entries for a point's menu, after its actions and before copying. */
    menu?: (item: Row) => MenuSections;
    /** Draws the tooltip for a point; the chart places it. Render
     * `<ScatterTooltipContent reading={reading} />` inside to extend it. */
    tooltip?: (reading: ScatterReading<Row>) => ReactNode;
  };

/** A row as the chart places it. */
type Point<Row> = {
  row: Row;
  id: string;
  label: string;
  x: number;
  y: number;
  group: string | undefined;
};

function formatNumber(value: number) {
  return numberFormat(undefined, { maximumFractionDigits: 1 }).format(value);
}

/** Axis ticks read compact, such as "10k", as on every other chart. */
function formatTick(value: number) {
  return numberFormat(undefined, {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);
}

/** An axis name with its unit, such as "Traffic (visits)". */
function axisTitle(label: string, unit: ChartUnit | undefined) {
  const name = unitFor(unit);
  return name ? `${label} (${name})` : label;
}

/** Round ticks from zero past every value, so no point sits on the edge. */
function scale(values: readonly number[]) {
  const { domain, ticks } = valueTicks(
    Math.min(0, ...values),
    Math.max(0, ...values),
    3
  );
  const [low, high] = domain;
  function position(value: number) {
    return ((value - low) / (high - low)) * 100;
  }
  return { position, ticks };
}

/** Independent finite X/Y observations on linear axes that include zero.
 * Negative and constant coordinates are supported. Axis labels and units describe
 * tooltips as well as the plot; xFormat/yFormat format ticks and tooltip values.
 * Compose inside VisualizationWidget; hover/touch tooltips need no caller state. */
export function ScatterChart<Row>({
  rows,
  id: idField,
  label: labelField,
  x: xField,
  y: yField,
  xLabel,
  yLabel,
  xUnit,
  yUnit,
  group: groupField,
  ariaLabel,
  xFormat,
  yFormat,
  horizontalGrid = true,
  itemActions,
  menu,
  tooltip = reading => <ScatterTooltipContent reading={reading} />,
  loading = false,
  empty,
  className,
}: ScatterChartProps<Row>) {
  const formatX = xFormat ? formatterFor(xFormat) : formatNumber;
  const formatY = yFormat ? formatterFor(yFormat) : formatNumber;
  const tickX = xFormat ? formatX : formatTick;
  const tickY = yFormat ? formatY : formatTick;
  const points = useMemo(() => {
    const [id, label, x, y] = [
      fieldReader(idField),
      fieldReader(labelField),
      fieldReader(xField),
      fieldReader(yField),
    ];
    const group =
      groupField === undefined ? undefined : fieldReader(groupField);
    return rows.map((row): Point<Row> => {
      const category = group?.(row);
      return {
        row,
        id: id(row),
        label: label(row),
        x: x(row),
        y: y(row),
        group: hasLabel(category) ? category : undefined,
      };
    });
  }, [rows, idField, labelField, xField, yField, groupField]);
  const items = useScatterChartItems(ariaLabel, points);
  const colors = useMemo(
    () => groupColors(items.map(item => item.group)),
    [items]
  );
  function reading(item: Point<Row>) {
    const group = item.group === undefined ? '' : `, ${item.group}`;
    return `${xLabel} ${withUnit(formatX(item.x), item.x, xUnit)}, ${yLabel} ${withUnit(formatY(item.y), item.y, yUnit)}${group}`;
  }
  const itemMenu = useItemMenu<Point<Row>>({
    ariaLabel,
    itemActions: itemActions && (item => itemActions(item.row)),
    menu: menu && (item => menu(item.row)),
    describe: item => ({
      label: item.label,
      reading: `${xLabel}: ${withUnit(formatX(item.x), item.x, xUnit)}\n${yLabel}: ${withUnit(formatY(item.y), item.y, yUnit)}${item.group === undefined ? '' : `\n${item.group}`}`,
    }),
    table: () => [
      [
        'Label',
        axisTitle(xLabel, xUnit),
        axisTitle(yLabel, yUnit),
        ...(colors.size ? ['Group'] : []),
      ],
      ...items.map(item => [
        item.label,
        String(item.x),
        String(item.y),
        ...(colors.size ? [item.group ?? ''] : []),
      ]),
    ],
  });
  const xScale = scale(items.map(item => item.x));
  const yScale = scale(items.map(item => item.y));
  const plotRef = useRef<ComponentRef<'div'>>(null);
  // One point is in the tab order; arrow keys move between points from left
  // to right, so every point and its actions are reachable by keyboard.
  const order = useMemo(
    () =>
      items
        .map((item, index) => ({ item, index }))
        .sort((a, b) => a.item.x - b.item.x || a.item.y - b.item.y)
        .map(entry => entry.index),
    [items]
  );
  const [focused, setFocused] = useState<number | null>(null);
  const tabStop =
    focused !== null && focused < items.length ? focused : (order[0] ?? 0);
  function moveFocus(
    event: KeyboardEvent<ComponentRef<'button'>>,
    index: number
  ) {
    const at = order.indexOf(index);
    const next =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? order[Math.min(order.length - 1, at + 1)]
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? order[Math.max(0, at - 1)]
          : event.key === 'Home'
            ? order[0]
            : event.key === 'End'
              ? order.at(-1)
              : undefined;
    if (next === undefined) return;
    event.preventDefault();
    sampleElement(plotRef.current, next)
      ?.querySelector<HTMLElement>('.altertable-scatter-point')
      ?.focus();
  }
  return (
    <figure
      className={classNames('altertable-scatter-chart', className)}
      aria-label={ariaLabel}
      aria-busy={loading || undefined}
    >
      {(loading || items.length === 0) && (
        <Placeholder loading={loading} empty={empty} shape={<ScatterShape />} />
      )}
      {!loading && items.length > 0 && (
        <>
          {colors.size > 0 && (
            <ChartLegend aria-label={`${ariaLabel} key`}>
              {groupItems(colors)}
            </ChartLegend>
          )}
          <p className="altertable-scatter-axis-title">
            {axisTitle(yLabel, yUnit)}
          </p>
          <div className="altertable-scatter-axes">
            {yScale.ticks.map(value => (
              <span
                key={value}
                className="altertable-scatter-y-tick"
                style={{ bottom: `${yScale.position(value)}%` }}
                aria-hidden="true"
                title={formatY(value)}
              >
                {tickY(value)}
              </span>
            ))}
            <div className="altertable-scatter-plot" ref={plotRef}>
              {horizontalGrid &&
                yScale.ticks.map(value => (
                  <div
                    key={value}
                    className="altertable-scatter-gridline"
                    style={{ bottom: `${yScale.position(value)}%` }}
                    aria-hidden="true"
                  />
                ))}
              {xScale.ticks.map((value, index) => (
                <span
                  key={index}
                  className="altertable-scatter-x-tick"
                  data-edge={
                    index === 0
                      ? 'start'
                      : index === xScale.ticks.length - 1
                        ? 'end'
                        : undefined
                  }
                  style={{ left: `${xScale.position(value)}%` }}
                  aria-hidden="true"
                  title={formatX(value)}
                >
                  {tickX(value)}
                </span>
              ))}
              <ChartTooltip
                variant="chart"
                className="altertable-chart-samples"
                samples={{
                  at: event =>
                    sampleAt(event.target, '.altertable-scatter-sample'),
                  element: index => sampleElement(plotRef.current, index),
                }}
                content={index => {
                  const item = items[index];
                  return item
                    ? tooltip({
                        row: item.row,
                        label: item.label,
                        x: item.x,
                        y: item.y,
                        xText: `${withUnit(formatX(item.x), item.x, xUnit)}`,
                        yText: `${withUnit(formatY(item.y), item.y, yUnit)}`,
                        xLabel,
                        yLabel,
                        group: item.group,
                      })
                    : null;
                }}
              >
                {items.map((item, index) => {
                  const trigger = itemMenu.triggerProps(item);
                  return (
                    <span
                      key={item.id}
                      {...sampleProps(index)}
                      className="altertable-scatter-sample"
                      style={{
                        left: `${xScale.position(item.x)}%`,
                        bottom: `${yScale.position(item.y)}%`,
                      }}
                    >
                      <button
                        data-atbl-focus="ring"
                        data-atbl-control="action"
                        type="button"
                        tabIndex={index === tabStop ? 0 : -1}
                        className="altertable-scatter-point"
                        aria-label={`${item.label}: ${reading(item)}`}
                        {...trigger}
                        onFocus={() => setFocused(index)}
                        onKeyDown={event => {
                          moveFocus(event, index);
                          trigger.onKeyDown(event);
                        }}
                      >
                        <span
                          style={
                            colors.size
                              ? { color: groupColor(colors, item.group) }
                              : undefined
                          }
                        />
                      </button>
                    </span>
                  );
                })}
              </ChartTooltip>
            </div>
          </div>
          <p className="altertable-scatter-axis-title altertable-scatter-x-title">
            {axisTitle(xLabel, xUnit)}
          </p>
        </>
      )}
      {itemMenu.node}
    </figure>
  );
}

// A loose rising cloud, as x and y percentages.
const scatterDots = [
  [8, 18],
  [14, 30],
  [20, 24],
  [27, 41],
  [33, 35],
  [39, 52],
  [46, 44],
  [52, 60],
  [58, 49],
  [64, 68],
  [71, 58],
  [77, 74],
  [84, 66],
  [90, 82],
];

/** Axes and a cloud of points, without values. */
function ScatterShape() {
  return (
    <div className="altertable-scatter-placeholder">
      {scatterDots.map(([x, y], index) => (
        <span
          key={index}
          className="altertable-placeholder-shape"
          style={{ left: `${x}%`, bottom: `${y}%` }}
        />
      ))}
    </div>
  );
}

/** One point, with its coordinates formatted. */
export type ScatterReading<Row> = {
  row: Row;
  label: string;
  x: number;
  y: number;
  /** X with its unit, such as "1,200 requests". */
  xText: string;
  yText: string;
  xLabel: string;
  yLabel: string;
  group: string | undefined;
};

export type ScatterTooltipContentProps = { reading: ScatterReading<unknown> };

/** The scatter's own tooltip content, for custom tooltips that add to it. */
export function ScatterTooltipContent({ reading }: ScatterTooltipContentProps) {
  return (
    <>
      <strong>{reading.label}</strong>
      <span>
        {reading.xLabel}: {reading.xText}
      </span>
      <span>
        {reading.yLabel}: {reading.yText}
      </span>
      {reading.group !== undefined && <span>{reading.group}</span>}
    </>
  );
}
