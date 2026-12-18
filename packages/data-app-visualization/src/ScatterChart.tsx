import { numberFormat } from '@altertable/data-app/format';
import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';

import type { MenuSections } from './action-menu.tsx';
import { useScatterChartItems } from './chart-data.ts';
import type { HorizontalGridProps } from './chart-data.ts';
import {
  formatterFor,
  valueTicks,
  type ChartValueFormat,
} from './chart-model.ts';
import {
  sampleAt,
  sampleElement,
  sampleProps,
} from './chart-sample-window.tsx';
import { unitFor, withUnit, type ChartUnit } from './chart-unit.ts';
import { ChartTooltip } from './ChartTooltip.tsx';
import { classNames } from './classNames.ts';
import type { ItemActions } from './ExplorationActionControl.tsx';
import { useItemMenu } from './item-menu.tsx';
import { Placeholder, type DataStateProps } from './Placeholder.tsx';
import { fieldReader, type RowField } from './row-field.ts';

export type ScatterChartProps<Row> = HorizontalGridProps &
  DataStateProps & {
    ariaLabel: string;
    rows: readonly Row[];
    /** A stable key per point. */
    id: RowField<Row, string>;
    label: RowField<Row, string>;
    x: RowField<Row, number>;
    y: RowField<Row, number>;
    /** Actions for a point. A sole action, or the one marked `primary`, runs on
     * press; every point also has a menu that copies it and every point. */
    itemActions?: ItemActions<Row>;
    /** More entries for a point's menu, after its actions and before copying. */
    menu?: (item: Row) => MenuSections;
    /** Draws the tooltip for a point; the chart places it. Render
     * `<ScatterTooltipContent reading={reading} />` inside to extend it. */
    tooltip?: (reading: ScatterReading<Row>) => ReactNode;
    xLabel: string;
    yLabel: string;
    xUnit: ChartUnit;
    yUnit: ChartUnit;
    /** Formats an x value without its unit, which `xUnit` adds. */
    xFormat?: ChartValueFormat;
    /** Formats a y value without its unit, which `yUnit` adds. */
    yFormat?: ChartValueFormat;
    className?: string;
  };

/** A row as the chart places it. */
type Point<Row> = { row: Row; id: string; label: string; x: number; y: number };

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
    return rows.map((row): Point<Row> => ({
      row,
      id: id(row),
      label: label(row),
      x: x(row),
      y: y(row),
    }));
  }, [rows, idField, labelField, xField, yField]);
  const items = useScatterChartItems(ariaLabel, points);
  function reading(item: Point<Row>) {
    return `${xLabel} ${withUnit(formatX(item.x), item.x, xUnit)}, ${yLabel} ${withUnit(formatY(item.y), item.y, yUnit)}`;
  }
  const itemMenu = useItemMenu<Point<Row>>({
    ariaLabel,
    itemActions: itemActions && (item => itemActions(item.row)),
    menu: menu && (item => menu(item.row)),
    describe: item => ({
      label: item.label,
      reading: `${xLabel}: ${withUnit(formatX(item.x), item.x, xUnit)}\n${yLabel}: ${withUnit(formatY(item.y), item.y, yUnit)}`,
    }),
    table: () =>
      [
        [
          'Label',
          `${xLabel} (${unitFor(xUnit)})`,
          `${yLabel} (${unitFor(yUnit)})`,
        ],
        ...items.map(item => [item.label, String(item.x), String(item.y)]),
      ]
        .map(cells => cells.join('\t'))
        .join('\n'),
  });
  const xScale = scale(items.map(item => item.x));
  const yScale = scale(items.map(item => item.y));
  const plotRef = useRef<ComponentRef<'div'>>(null);
  // The y-axis gutter fits the widest tick label, up to a third of the chart,
  // so formatted ticks such as "1,000 ms" read in full.
  const [gutter, setGutter] = useState<number | null>(null);
  const tickText = yScale.ticks.map(tickY).join('\n');
  useLayoutEffect(() => {
    const plot = plotRef.current;
    if (!plot) return;
    const labels = plot.querySelectorAll<HTMLElement>(
      '.altertable-scatter-gridline > span'
    );
    const widest = Math.max(0, ...[...labels].map(label => label.scrollWidth));
    const limit = (plot.parentElement?.clientWidth ?? Infinity) / 3;
    setGutter(Math.ceil(Math.min(limit, Math.max(40, widest))));
  }, [tickText, loading]);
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
          <p className="altertable-scatter-axis-title">
            {yLabel}
            {unitFor(yUnit) && ` (${unitFor(yUnit)})`}
          </p>
          <div
            className="altertable-scatter-axes"
            style={
              gutter === null
                ? undefined
                : ({
                    '--atbl-internal-scatter-gutter': `${gutter}px`,
                  } as CSSProperties)
            }
          >
            <div className="altertable-scatter-plot" ref={plotRef}>
              {yScale.ticks.map((value, index) => (
                <div
                  key={index}
                  className="altertable-scatter-gridline"
                  style={{
                    bottom: `${yScale.position(value)}%`,
                    borderTopStyle: horizontalGrid ? undefined : 'none',
                  }}
                  aria-hidden="true"
                >
                  <span title={formatY(value)}>{tickY(value)}</span>
                </div>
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
                        <span />
                      </button>
                    </span>
                  );
                })}
              </ChartTooltip>
            </div>
          </div>
          <p className="altertable-scatter-axis-title altertable-scatter-x-title">
            {xLabel}
            {unitFor(xUnit) && ` (${unitFor(xUnit)})`}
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
    </>
  );
}
