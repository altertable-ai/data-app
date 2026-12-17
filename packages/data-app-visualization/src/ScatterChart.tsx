import { numberFormat } from '@altertable/data-app/internal';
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
import type { ScatterChartItem, HorizontalGridProps } from './chart-data.ts';
import { valueTicks } from './chart-model.ts';
import {
  sampleAt,
  sampleElement,
  sampleProps,
} from './chart-sample-window.tsx';
import { ChartTooltip } from './ChartTooltip.tsx';
import type { ItemActions } from './ExplorationActionControl.tsx';
import { useItemMenu } from './item-menu.tsx';
import { Placeholder, type DataStateProps } from './Placeholder.tsx';
export type { ScatterChartItem } from './chart-data.ts';
export type ScatterChartProps<Row extends ScatterChartItem = ScatterChartItem> =
  HorizontalGridProps &
    DataStateProps & {
      items: readonly Row[];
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
      xUnit: string;
      yUnit: string;
      ariaLabel: string;
      /** Formats an x value without its unit, which `xUnit` adds. */
      formatX?: (value: number) => string;
      /** Formats a y value without its unit, which `yUnit` adds. */
      formatY?: (value: number) => string;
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
 * tooltips as well as the plot; formatX/formatY format ticks and tooltip values.
 * Compose inside VisualizationWidget; hover/touch tooltips need no caller state. */
export function ScatterChart<Row extends ScatterChartItem>({
  items: suppliedItems,
  xLabel,
  yLabel,
  xUnit,
  yUnit,
  ariaLabel,
  formatX: suppliedFormatX,
  formatY: suppliedFormatY,
  horizontalGrid = true,
  itemActions,
  menu,
  tooltip = reading => <ScatterTooltipContent reading={reading} />,
  loading = false,
  empty,
}: ScatterChartProps<Row>) {
  const formatX = suppliedFormatX ?? formatNumber;
  const formatY = suppliedFormatY ?? formatNumber;
  const tickX = suppliedFormatX ?? formatTick;
  const tickY = suppliedFormatY ?? formatTick;
  const items = useScatterChartItems(ariaLabel, suppliedItems);
  function reading(item: Row) {
    return `${xLabel} ${formatX(item.x)} ${xUnit}, ${yLabel} ${formatY(item.y)} ${yUnit}`;
  }
  const itemMenu = useItemMenu<Row>({
    ariaLabel,
    itemActions,
    menu,
    describe: item => ({
      label: item.label,
      reading: `${xLabel}: ${formatX(item.x)} ${xUnit}\n${yLabel}: ${formatY(item.y)} ${yUnit}`,
    }),
    table: () =>
      [
        ['Label', `${xLabel} (${xUnit})`, `${yLabel} (${yUnit})`],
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
      className="altertable-scatter-chart"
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
            {yUnit && ` (${yUnit})`}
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
                        row: item,
                        label: item.label,
                        x: item.x,
                        y: item.y,
                        xText: `${formatX(item.x)} ${xUnit}`,
                        yText: `${formatY(item.y)} ${yUnit}`,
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
                        data-atbl-control="default"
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
            {xUnit && ` (${xUnit})`}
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
