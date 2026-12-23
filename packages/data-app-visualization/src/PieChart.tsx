import { numberFormat } from '@altertable/data-app/format';
import {
  type ComponentRef,
  type CSSProperties,
  type ReactNode,
  useMemo,
  useState,
} from 'react';

import type { MenuSections } from './action-menu.tsx';
import { useValueChartItems } from './chart-data.ts';
import { formatterFor } from './chart-model.ts';
import { unitFor, withUnit } from './chart-unit.ts';
import { chartColor, chartItemColor } from './chartColor.ts';
import { ChartLegend } from './ChartLegend.tsx';
import { classNames } from './classNames.ts';
import { useDrawnParts } from './drawn-parts.ts';
import type { ItemActions } from './ExplorationActionControl.tsx';
import { useItemMenu } from './item-menu.tsx';
import { Placeholder, type DataStateProps } from './Placeholder.tsx';
import { fieldReader } from './row-field.ts';
import { Tooltip } from './Tooltip.tsx';
import type { SharedProps, SpecProps } from './visualization-props.ts';

export type PieChartProps<Row> = DataStateProps &
  SharedProps<Row, SpecProps<'pie'>> & {
    ariaLabel: string;
    /** Actions for a part. A sole action, or the one marked `primary`, runs on press. */
    itemActions?: ItemActions<Row>;
    /** More entries for a part's menu, after its actions and before copying. */
    menu?: (row: Row) => MenuSections;
    /** Draws the tooltip for a part; the chart places it. Render
     * `<PieTooltipContent reading={reading} />` inside to extend the default. */
    tooltip?: (reading: PieReading<Row>) => ReactNode;
    /** Draws the ring's center: the total, or the part the reader points at.
     * Render `<PieCenter {...state} />` inside to extend it; `null` leaves it empty. */
    center?: (state: PieCenterState<Row>) => ReactNode;
  };

/** One part of the whole, with its values formatted. */
export type PieReading<Row> = {
  row: Row;
  label: string;
  value: number;
  /** The value with its unit, such as "5,400 visits". */
  text: string;
  /** The part's fraction of the total, from 0 to 1. */
  share: number;
  /** The share as a percentage, such as "54%". */
  shareText: string;
  /** The part's color, as a CSS color. */
  color: string;
};

export type PieCenterState<Row> = {
  total: number;
  /** The total, formatted. */
  totalText: string;
  unit: string;
  /** The part the reader points at, or null. */
  active: PieReading<Row> | null;
};

/** Nonnegative, mutually exclusive parts; shares use the sum of supplied items.
 * Include Other to represent the whole. Zero values remain in the legend; all-zero
 * data shows an empty circle. Colors follow item order. Compose inside VisualizationWidget;
 * hover/touch tooltips coordinate slice and legend emphasis without caller state.
 * Past ten parts, static mode sums the smallest. */
export function PieChart<Row>({
  rows,
  id: idField,
  label: labelField,
  value: valueField,
  unit,
  ariaLabel,
  showLegend = true,
  valueFormat,
  itemActions,
  menu,
  tooltip = reading => <PieTooltipContent reading={reading} />,
  center = state => <PieCenter {...state} />,
  loading = false,
  empty,
  className,
}: PieChartProps<Row>) {
  const formatValue = formatterFor(valueFormat);
  const parts = useMemo(() => {
    const [id, label, value] = [
      fieldReader(idField),
      fieldReader(labelField),
      fieldReader(valueField),
    ];
    return rows.map(row => ({
      row,
      id: id(row),
      label: label(row),
      value: value(row),
    }));
  }, [rows, idField, labelField, valueField]);
  const items = useValueChartItems('pie', ariaLabel, parts);
  const { drawn, others } = useDrawnParts(items);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [plotOpen, setPlotOpen] = useState(false);
  const [legendId, setLegendId] = useState<string | null>(null);
  const sum = items.reduce((value, item) => value + item.value, 0);
  const slices: (PieReading<Row> & { id: string; path: string })[] = [];
  function percent(share: number) {
    return numberFormat('en-US', {
      style: 'percent',
      maximumFractionDigits: 1,
    }).format(share);
  }
  let cursor = -Math.PI / 2;
  for (const [index, item] of drawn.entries()) {
    const share = sum > 0 ? item.value / sum : 0;
    const start = cursor;
    cursor += share * Math.PI * 2;
    slices.push({
      id: item.id,
      row: item.row,
      label: item.label,
      value: item.value,
      text: withUnit(formatValue(item.value), item.value, unit),
      share,
      shareText: percent(share),
      color: chartItemColor(item.id, index),
      path: ringSlice(start, cursor),
    });
  }
  type Slice = (typeof slices)[number];
  function reading(slice: Slice) {
    return `${slice.text} · ${slice.shareText}`;
  }
  // Slices take no focus, so their actions return it to the slice's legend row.
  const [legendRows] = useState(
    () => new Map<string, ComponentRef<'button'>>()
  );
  const itemMenu = useItemMenu<Slice>({
    ariaLabel,
    itemActions: itemActions && (slice => itemActions(slice.row)),
    menu: menu && (slice => menu(slice.row)),
    describe: slice => ({ label: slice.label, reading: reading(slice) }),
    table: () => [
      ['Label', unitFor(unit), 'Share'],
      ...slices.map(slice => [
        slice.label,
        String(slice.value),
        slice.shareText,
      ]),
    ],
  });
  const activeId = plotOpen && previewId ? previewId : legendId;
  const active = slices.find(slice => slice.id === activeId);
  const preview = slices.find(slice => slice.id === previewId);
  return (
    <figure
      className={classNames('altertable-pie-chart', className)}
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
              content={preview ? tooltip(preview) : null}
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
                        () => legendRows.get(slice.id) ?? null
                      );
                      return (
                        <path
                          key={slice.id}
                          d={slice.path}
                          fill={slice.color}
                          className="altertable-pie-slice"
                          data-active={slice.id === activeId || undefined}
                          onPointerDown={event => {
                            if (plotOpen && previewId !== slice.id)
                              event.preventDefault();
                            setPreviewId(slice.id);
                          }}
                          onPointerEnter={event => {
                            if (event.pointerType === 'mouse')
                              setPreviewId(slice.id);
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
                {others && others.value > 0 && (
                  <path
                    d={ringSlice(cursor, Math.PI * 1.5)}
                    fill={chartColor('other')}
                    className="altertable-pie-slice"
                  />
                )}
              </svg>
            </Tooltip>
            {/* The whole, or the share of the part the reader points at; its
                value is in the highlighted legend row. */}
            {sum > 0 && (
              <div className="altertable-pie-center" aria-hidden="true">
                {center({
                  total: sum,
                  totalText: formatValue(sum),
                  unit: unitFor(unit, sum),
                  active: active ?? null,
                })}
              </div>
            )}
            {sum === 0 && (
              <span className="altertable-pie-empty-label">
                No nonzero values
              </span>
            )}
          </div>
          {/* Without its legend shown, the pie keeps it for keyboards and screen
              readers: focus highlights the slice and its share in the center. */}
          <ChartLegend
            layout="vertical"
            aria-label={`${ariaLabel} legend`}
            className={classNames(
              'altertable-pie-legend',
              !showLegend && 'altertable-sr-only'
            )}
          >
            {slices.map(slice => (
              <ChartLegend.Item key={slice.id}>
                <Tooltip
                  variant="chart"
                  content={tooltip(slice)}
                  onOpenChange={open =>
                    setLegendId(current =>
                      open ? slice.id : current === slice.id ? null : current
                    )
                  }
                >
                  <button
                    type="button"
                    data-atbl-focus="ring"
                    data-active={slice.id === activeId || undefined}
                    style={{ '--atbl-pie-color': slice.color } as CSSProperties}
                    ref={row => {
                      if (row) legendRows.set(slice.id, row);
                      else legendRows.delete(slice.id);
                    }}
                    {...itemMenu.triggerProps(slice)}
                    // Keyboard focus highlights the part, as hovering does.
                    onFocus={() => setLegendId(slice.id)}
                    onBlur={() =>
                      setLegendId(current =>
                        current === slice.id ? null : current
                      )
                    }
                  >
                    <ChartLegend.Marker kind="square" color={slice.color} />
                    <ChartLegend.Label className="altertable-pie-label">
                      {slice.label}
                    </ChartLegend.Label>
                    <strong className="altertable-pie-value">
                      {formatValue(slice.value)}
                      <span className="altertable-sr-only">
                        {' '}
                        {unitFor(unit)},
                      </span>
                    </strong>
                    <span className="altertable-pie-share">
                      {slice.shareText}
                    </span>
                  </button>
                </Tooltip>
              </ChartLegend.Item>
            ))}
            {others && (
              <ChartLegend.Item className="altertable-pie-row">
                <ChartLegend.Marker kind="square" color={chartColor('other')} />
                <ChartLegend.Label className="altertable-pie-label">
                  {others.label}
                </ChartLegend.Label>
                <strong className="altertable-pie-value">
                  {formatValue(others.value)}
                  <span className="altertable-sr-only"> {unitFor(unit)},</span>
                </strong>
                <span className="altertable-pie-share">
                  {percent(sum > 0 ? others.value / sum : 0)}
                </span>
              </ChartLegend.Item>
            )}
          </ChartLegend>
        </div>
      )}
      {itemMenu.node}
    </figure>
  );
}

export type PieTooltipContentProps = { reading: PieReading<unknown> };

/** The pie's own tooltip content, for custom tooltips that add to it. */
export function PieTooltipContent({ reading }: PieTooltipContentProps) {
  return (
    <>
      <strong>{reading.label}</strong>
      <span>
        {reading.text} · {reading.shareText}
      </span>
    </>
  );
}

/** The pie's own center: the total at rest, and the share of the part the
 * reader points at, which its highlighted legend row reads in full. */
export function PieCenter({
  totalText,
  unit,
  active,
}: PieCenterState<unknown>) {
  return (
    <p>
      <strong>{active ? active.shareText : totalText}</strong>
      <span>{active ? active.label : unit}</span>
    </p>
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
