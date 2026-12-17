import { formatNumber } from '@altertable/data-app/format';
import { numberFormat } from '@altertable/data-app/internal';
import { type ComponentRef, type CSSProperties, useState } from 'react';

import type { MenuSections } from './action-menu.tsx';
import type { ChartItem, ValueChartProps } from './chart-data.ts';
import { useValueChartItems } from './chart-data.ts';
import { chartItemColor } from './chartColor.ts';
import { ChartLegend } from './ChartLegend.tsx';
import { useItemMenu } from './item-menu.tsx';
import { Placeholder } from './Placeholder.tsx';
import { Tooltip } from './Tooltip.tsx';

export type PieChartItem = ChartItem;
export type PieChartProps<Row extends PieChartItem = PieChartItem> =
  ValueChartProps<Row> & {
    /** Omit the built-in key when composing a separate ChartLegend. */
    showLegend?: boolean;
    /** More entries for a part's menu, after its actions and before copying. */
    menu?: (item: Row) => MenuSections;
  };

/** Nonnegative, mutually exclusive parts; shares use the sum of supplied items.
 * Include Other to represent the whole. Zero values remain in the legend; all-zero
 * data shows an empty circle. Colors follow item order. Compose inside VisualizationWidget;
 * hover/touch tooltips coordinate slice and legend emphasis without caller state. */
export function PieChart<Row extends PieChartItem>({
  items: suppliedItems,
  unit,
  ariaLabel,
  showLegend = true,
  formatValue = formatNumber,
  itemActions,
  menu,
  loading = false,
  empty,
}: PieChartProps<Row>) {
  const items = useValueChartItems('pie', ariaLabel, suppliedItems);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [plotOpen, setPlotOpen] = useState(false);
  const [legendId, setLegendId] = useState<string | null>(null);
  const sum = items.reduce((value, item) => value + Math.max(0, item.value), 0);
  const slices: { row: Row; share: number; color: string; path: string }[] = [];
  let cursor = -Math.PI / 2;
  for (const [index, item] of items.entries()) {
    const share = sum > 0 ? item.value / sum : 0;
    const start = cursor;
    cursor += share * Math.PI * 2;
    slices.push({
      row: item,
      share,
      color: chartItemColor(item.id, index),
      path: ringSlice(start, cursor),
    });
  }
  type Slice = (typeof slices)[number];
  function percent(share: number) {
    return numberFormat('en-US', {
      style: 'percent',
      maximumFractionDigits: 1,
    }).format(share);
  }
  function reading(slice: Slice) {
    return `${formatValue(slice.row.value)} ${unit} · ${percent(slice.share)}`;
  }
  // Slices take no focus, so their actions return it to the slice's legend row.
  const [legendRows] = useState(
    () => new Map<string, ComponentRef<'button'>>()
  );
  const itemMenu = useItemMenu<Slice>({
    ariaLabel,
    itemActions: itemActions && (slice => itemActions(slice.row)),
    menu: menu && (slice => menu(slice.row)),
    describe: slice => ({ label: slice.row.label, reading: reading(slice) }),
    table: () =>
      [
        ['Label', unit, 'Share'],
        ...slices.map(slice => [
          slice.row.label,
          String(slice.row.value),
          percent(slice.share),
        ]),
      ]
        .map(cells => cells.join('\t'))
        .join('\n'),
  });
  const activeId = plotOpen && previewId ? previewId : legendId;
  const active = slices.find(slice => slice.row.id === activeId);
  const preview = slices.find(slice => slice.row.id === previewId);
  return (
    <figure
      className="altertable-pie-chart"
      aria-label={ariaLabel}
      aria-busy={loading || undefined}
    >
      {(loading || items.length === 0) && (
        <Placeholder
          loading={loading}
          empty={empty}
          shape={
            <div className="altertable-pie-body altertable-pie-placeholder">
              <span className="altertable-placeholder-shape" />
              <div>
                {placeholderRows.map(width => (
                  <span
                    key={width}
                    className="altertable-placeholder-shape"
                    style={{ width: `${width}%` }}
                  />
                ))}
              </div>
            </div>
          }
        />
      )}
      {!loading && items.length > 0 && (
        <div className="altertable-pie-body">
          <div className="altertable-pie-plot">
            <Tooltip
              variant="chart"
              className="altertable-pie-tooltip"
              onOpenChange={setPlotOpen}
              content={
                preview ? (
                  <>
                    <strong>{preview.row.label}</strong>
                    <span>{reading(preview)}</span>
                  </>
                ) : null
              }
            >
              {/* The legend reads and acts on every part; slices are a
                  pointer's way to the same menus. */}
              <svg viewBox="0 0 220 220" aria-hidden="true" focusable="false">
                {sum === 0 ? (
                  <circle
                    cx="110"
                    cy="110"
                    r="100"
                    className="altertable-pie-empty"
                  />
                ) : (
                  slices
                    .filter(slice => slice.share > 0)
                    .map(slice => {
                      const { onClick, onContextMenu } = itemMenu.triggerProps(
                        slice,
                        () => legendRows.get(slice.row.id) ?? null
                      );
                      return (
                        <path
                          key={slice.row.id}
                          d={slice.path}
                          fill={slice.color}
                          className="altertable-pie-slice"
                          data-active={slice.row.id === activeId || undefined}
                          onPointerDown={event => {
                            if (plotOpen && previewId !== slice.row.id)
                              event.preventDefault();
                            setPreviewId(slice.row.id);
                          }}
                          onPointerEnter={event => {
                            if (event.pointerType === 'mouse')
                              setPreviewId(slice.row.id);
                          }}
                          onPointerLeave={event => {
                            if (event.pointerType === 'mouse')
                              setPreviewId(null);
                          }}
                          onClick={onClick}
                          onContextMenu={onContextMenu}
                        />
                      );
                    })
                )}
              </svg>
            </Tooltip>
            {/* The whole, or the share of the part the reader points at; its
                value is in the highlighted legend row. */}
            {sum > 0 && (
              <p className="altertable-pie-center" aria-hidden="true">
                <strong>
                  {active ? percent(active.share) : formatValue(sum)}
                </strong>
                <span>{active ? active.row.label : unit}</span>
              </p>
            )}
            {sum === 0 && (
              <span className="altertable-pie-empty-label">
                No nonzero values
              </span>
            )}
          </div>
          {showLegend && (
            <ChartLegend
              layout="vertical"
              aria-label={`${ariaLabel} legend`}
              className="altertable-pie-legend"
            >
              {slices.map(slice => (
                <ChartLegend.Item key={slice.row.id}>
                  <Tooltip
                    variant="chart"
                    content={
                      <>
                        <strong>{slice.row.label}</strong>
                        <span>{reading(slice)}</span>
                      </>
                    }
                    onOpenChange={open =>
                      setLegendId(current =>
                        open
                          ? slice.row.id
                          : current === slice.row.id
                            ? null
                            : current
                      )
                    }
                  >
                    <button
                      type="button"
                      data-atbl-focus="ring"
                      data-active={slice.row.id === activeId || undefined}
                      style={
                        { '--atbl-pie-color': slice.color } as CSSProperties
                      }
                      ref={row => {
                        if (row) legendRows.set(slice.row.id, row);
                        else legendRows.delete(slice.row.id);
                      }}
                      {...itemMenu.triggerProps(slice)}
                    >
                      <ChartLegend.Marker kind="square" color={slice.color} />
                      <ChartLegend.Label className="altertable-pie-label">
                        {slice.row.label}
                      </ChartLegend.Label>
                      <strong className="altertable-pie-value">
                        {formatValue(slice.row.value)}
                        <span className="altertable-sr-only"> {unit},</span>
                      </strong>
                      <span className="altertable-pie-share">
                        {percent(slice.share)}
                      </span>
                    </button>
                  </Tooltip>
                </ChartLegend.Item>
              ))}
            </ChartLegend>
          )}
        </div>
      )}
      {itemMenu.node}
    </figure>
  );
}

/** Widths of the legend rows a loading pie shows, in percent. */
const placeholderRows = [70, 55, 40, 30];
const outer = 100;
const inner = 72;

/** A ring segment from `start` to `end`, in radians, drawn through its middle so
 * a whole ring still closes. */
function ringSlice(start: number, end: number) {
  const middle = (start + end) / 2;
  function point(angle: number, radius: number) {
    return `${110 + Math.cos(angle) * radius},${110 + Math.sin(angle) * radius}`;
  }
  return [
    `M${point(start, outer)}`,
    `A${outer},${outer} 0 0 1 ${point(middle, outer)}`,
    `A${outer},${outer} 0 0 1 ${point(end, outer)}`,
    `L${point(end, inner)}`,
    `A${inner},${inner} 0 0 0 ${point(middle, inner)}`,
    `A${inner},${inner} 0 0 0 ${point(start, inner)}`,
    'Z',
  ].join('');
}
