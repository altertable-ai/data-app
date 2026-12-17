import { numberFormat } from '@altertable/data-app/internal';
import { useRef, type ComponentRef } from 'react';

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
      xLabel: string;
      yLabel: string;
      xUnit: string;
      yUnit: string;
      ariaLabel: string;
      formatX?: (value: number) => string;
      formatY?: (value: number) => string;
    };

function formatNumber(value: number) {
  return numberFormat(undefined, { maximumFractionDigits: 1 }).format(value);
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
  formatX = formatNumber,
  formatY = formatNumber,
  horizontalGrid = true,
  itemActions,
  menu,
  loading = false,
  empty,
}: ScatterChartProps<Row>) {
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
          <div className="altertable-scatter-axes">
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
                  <span title={formatY(value)}>{formatY(value)}</span>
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
                  {formatX(value)}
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
                  return item ? (
                    <>
                      <strong>{item.label}</strong>
                      <span>
                        {xLabel}: {formatX(item.x)} {xUnit}
                      </span>
                      <span>
                        {yLabel}: {formatY(item.y)} {yUnit}
                      </span>
                    </>
                  ) : null;
                }}
              >
                {items.map((item, index) => (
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
                      tabIndex={-1}
                      className="altertable-scatter-point"
                      aria-label={`${item.label}: ${reading(item)}`}
                      {...itemMenu.triggerProps(item)}
                    >
                      <span />
                    </button>
                  </span>
                ))}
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
