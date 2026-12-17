import {
  FloatingPortal,
  flip,
  offset,
  shift,
  useFloating,
} from '@floating-ui/react';
import {
  memo,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentRef,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from 'react';

import {
  chartLinkStore,
  useChartLink,
  type ChartLink,
  type ChartLinkStore,
} from './chart-link.ts';
import {
  buildChartData,
  calloutSamples,
  layoutChart,
  nearestSample,
  sampleLabel,
  type ChartCallout,
  type ChartData,
  type ChartLayout,
  type ChartSeries,
  type ChartValueFormat,
  type ChartXValue,
  type SeriesData,
} from './chart-model.ts';
import { ChartLegend } from './ChartLegend.tsx';
import { classNames } from './classNames.ts';
import { useDataWarning } from './data-warnings.ts';
import {
  ExplorationActionMenu,
  getPrimaryExplorationAction,
  openExplorationMenu,
  useChartActions,
  type ExplorationAction,
  type ItemActions,
} from './ExplorationActionControl.tsx';
import { MenuButton, MenuTrigger } from './Menu.tsx';
import { TooltipSurface } from './TooltipSurface.tsx';

export type { ChartSeries, ChartValueFormat, ChartCallout, ChartXValue };

export type ChartProps<Row> = {
  /** Names the measures and scope for assistive technology. */
  ariaLabel: string;
  /** Rows to plot. Time charts sort them by time; category charts keep their order. */
  rows: readonly Row[];
  /** Each row's place on the horizontal axis: a `Date` or ISO date string draws
   * a time axis, any other string a category. Repeated or blank values are skipped. */
  x: (row: Row) => ChartXValue;
  /** Measures to draw, in legend and palette order. */
  series: readonly [ChartSeries<Row>, ...ChartSeries<Row>[]];
  /** Formats values on the axis, tooltip, and callouts. */
  valueFormat?: ChartValueFormat;
  /** Names the period that series' `previous` values come from. */
  comparisonLabel?: string;
  /** Moves with other charts given the same link: hover, highlight, and zoom. */
  link?: ChartLink;
  /** Horizontal lines at meaningful values, such as a target. */
  references?: readonly ChartReference[];
  /** Actions for the row under the reader's pointer or keyboard focus. */
  itemActions?: ItemActions<Row>;
  /** Dragging across a time chart selects a range. Without this, the drag zooms in. */
  onRangeSelect?: (range: { start: Date; end: Date }) => void;
  /** Plot height in pixels, without the legend. Defaults to 240. */
  height?: number;
  className?: string;
};

/** A labeled horizontal line, such as a goal or a limit. */
export type ChartReference = {
  value: number;
  label: string;
  axis?: 'start' | 'end';
};

type Inspection =
  | { kind: 'idle' }
  | { kind: 'pointer'; index: number; touch: boolean }
  | { kind: 'keyboard'; index: number }
  | { kind: 'selecting'; from: number; to: number };

const emptyHidden: ReadonlySet<string> = new Set();

/**
 * Lines, areas, and bars over time or categories, computed in one pass from
 * rows. Hover, touch, or arrow keys inspect a sample; the legend highlights
 * and hides series; dragging a time chart zooms in, and double-click or
 * Escape zooms out. Series with `previous` values compare periods.
 * @example
 * <Chart
 *   ariaLabel="Median page load, last 6 weeks"
 *   rows={rows}
 *   x={row => row.day}
 *   valueFormat={seconds => `${seconds.toFixed(2)}s`}
 *   series={[{ id: 'load', label: 'Load time', mark: 'area', value: row => row.p50, callouts: ['max', 'last'] }]}
 * />
 */
export function Chart<Row>({
  ariaLabel,
  rows,
  x,
  series,
  valueFormat,
  comparisonLabel = 'Previous period',
  link: suppliedLink,
  references,
  itemActions,
  onRangeSelect,
  height = 240,
  className,
}: ChartProps<Row>) {
  const ownLink = useChartLink();
  const store = chartLinkStore(suppliedLink ?? ownLink);
  const source = useId();
  const frameRef = useRef<ComponentRef<'div'>>(null);
  const size = useFrameSize(frameRef);
  const [hidden, setHidden] = useState(emptyHidden);
  const [inspection, setInspection] = useState<Inspection>({ kind: 'idle' });

  const data = useMemo(
    () => buildChartData({ rows, x, series, valueFormat }),
    [rows, x, series, valueFormat]
  );
  useDataWarning(
    ariaLabel,
    data.skipped
      ? `${data.skipped} rows with a blank or repeated x value were skipped.`
      : undefined,
    data.skipped
  );
  const link = useLinkState(store);
  const zoom = data.scale === 'time' ? link.zoom : null;
  const layout = useMemo(
    () =>
      size &&
      layoutChart(
        data,
        { width: size.width, height },
        { hidden, zoom },
        size.measure
      ),
    [data, size, height, hidden, zoom]
  );

  const activeIndex =
    inspection.kind === 'pointer' || inspection.kind === 'keyboard'
      ? inspection.index
      : undefined;
  const peerIndex =
    activeIndex === undefined && link.position?.source !== source
      ? peerSample(data, link.position?.key)
      : undefined;
  const shownIndex = activeIndex ?? peerIndex;

  function inspect(next: Inspection) {
    setInspection(next);
    const index =
      next.kind === 'pointer' || next.kind === 'keyboard'
        ? next.index
        : undefined;
    const key = index === undefined ? undefined : data.keys[index];
    store?.update({
      position: key === undefined ? null : { source, key },
    });
  }
  function clear() {
    setInspection({ kind: 'idle' });
    if (store?.read().position?.source === source)
      store.update({ position: null });
  }
  function zoomTo(range: readonly [number, number] | null) {
    store?.update({ zoom: range });
  }

  const chartActions = useChartActions();
  const actionRow =
    activeIndex === undefined ? undefined : data.rows[activeIndex];
  const actions: readonly ExplorationAction[] =
    itemActions && actionRow !== undefined && activeIndex !== undefined
      ? chartActions.actions(
          itemActions(actionRow),
          sampleLabel(data, activeIndex),
          summarize(data, activeIndex, hidden)
        )
      : [];
  const menuTrigger = useRef<ComponentRef<'button'>>(null);
  function runPrimaryAction() {
    const primary = getPrimaryExplorationAction(actions);
    if (primary) primary.onSelect(menuTrigger.current ?? undefined);
    else if (actions.length) menuTrigger.current?.click();
  }

  const pointer = useRef<{ x: number; id: number; dragged: boolean } | null>(
    null
  );
  function localX(event: PointerEvent<ComponentRef<'div'>>) {
    return event.clientX - event.currentTarget.getBoundingClientRect().left;
  }
  function onPointerDown(event: PointerEvent<ComponentRef<'div'>>) {
    if (!layout || event.button !== 0) return;
    const at = localX(event) + layout.plot.left;
    pointer.current = { x: at, id: event.pointerId, dragged: false };
    if (event.pointerType !== 'mouse') {
      const index = nearestSample(layout, at);
      if (index !== undefined) inspect({ kind: 'pointer', index, touch: true });
    }
  }
  function onPointerMove(event: PointerEvent<ComponentRef<'div'>>) {
    if (!layout) return;
    const at = localX(event) + layout.plot.left;
    const press = pointer.current;
    const canSelect =
      data.scale === 'time' && event.pointerType === 'mouse' && press;
    if (canSelect && (press.dragged || Math.abs(at - press.x) > 4)) {
      press.dragged = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      setInspection({ kind: 'selecting', from: press.x, to: at });
      return;
    }
    const index = nearestSample(layout, at);
    if (index === undefined) return;
    if (inspection.kind !== 'pointer' || inspection.index !== index)
      inspect({
        kind: 'pointer',
        index,
        touch: event.pointerType !== 'mouse',
      });
  }
  function onPointerUp(event: PointerEvent<ComponentRef<'div'>>) {
    const press = pointer.current;
    pointer.current = null;
    if (!layout || !press) return;
    if (inspection.kind === 'selecting' && layout.xToTime) {
      const left = Math.min(inspection.from, inspection.to);
      const right = Math.max(inspection.from, inspection.to);
      const start = layout.xToTime(Math.max(left, layout.plot.left));
      const end = layout.xToTime(Math.min(right, layout.plot.right));
      clear();
      if (right - left < 8 || end - start < data.interval) return;
      if (onRangeSelect)
        onRangeSelect({ start: new Date(start), end: new Date(end) });
      else zoomTo([start, end]);
      return;
    }
    if (event.pointerType === 'mouse' && !press.dragged) runPrimaryAction();
  }

  function onKeyDown(event: KeyboardEvent<ComponentRef<'div'>>) {
    if (!layout) return;
    const { start, end } = layout;
    const current = activeIndex ?? end;
    const page = Math.max(1, Math.round((end - start) / 10));
    const moves: Record<string, number> = {
      ArrowRight: current + 1,
      ArrowLeft: current - 1,
      PageUp: current - page,
      PageDown: current + page,
      Home: start,
      End: end - 1,
    };
    const target = moves[event.key];
    if (target !== undefined) {
      event.preventDefault();
      if (end > start)
        inspect({
          kind: 'keyboard',
          index: Math.min(end - 1, Math.max(start, target)),
        });
      return;
    }
    if (event.key === 'Escape') {
      if (inspection.kind !== 'idle') clear();
      else if (zoom) zoomTo(null);
      else return;
      event.preventDefault();
    } else if ((event.key === 'Enter' || event.key === ' ') && actions.length) {
      event.preventDefault();
      runPrimaryAction();
    } else if (
      (event.key === 'ContextMenu' ||
        (event.shiftKey && event.key === 'F10')) &&
      actions.length
    ) {
      openExplorationMenu(menuTrigger, event);
    }
  }

  const legendSeries = data.series;
  const hasComparison = legendSeries.some(item => item.previous);
  const showLegend = legendSeries.length > 1 || hasComparison;
  function toggle(id: string) {
    setHidden(current => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else if (next.size < legendSeries.length - 1) next.add(id);
      return next;
    });
  }
  const highlighted = link.series;

  const readout =
    activeIndex === undefined
      ? ''
      : `${sampleLabel(data, activeIndex)}: ${summarize(data, activeIndex, hidden)}`;

  return (
    <figure
      className={classNames('altertable-chart', className)}
      aria-label={ariaLabel}
    >
      {showLegend && (
        <ul className="altertable-chart-key" aria-label={`${ariaLabel} series`}>
          {legendSeries.map(item => (
            <li
              key={item.id}
              data-inactive={hidden.has(item.id) || undefined}
              onPointerEnter={() => store?.update({ series: item.id })}
              onPointerLeave={() => store?.update({ series: null })}
            >
              <button
                type="button"
                className="altertable-chart-key-toggle"
                data-atbl-focus="ring"
                data-atbl-control="default"
                aria-pressed={!hidden.has(item.id)}
                onFocus={() => store?.update({ series: item.id })}
                onBlur={() => store?.update({ series: null })}
                onClick={() => toggle(item.id)}
              >
                <ChartLegend.Marker
                  kind={item.mark === 'line' ? 'line' : item.mark}
                  color={item.color}
                />
                <span className="altertable-chart-key-label">{item.label}</span>
              </button>
            </li>
          ))}
          {hasComparison && (
            <li>
              <svg
                aria-hidden="true"
                focusable="false"
                viewBox="0 0 20 12"
                className="altertable-chart-legend-marker"
              >
                <path
                  d="M1 6H19"
                  stroke="var(--atbl-muted)"
                  strokeWidth="2"
                  strokeDasharray="3 3"
                  strokeLinecap="round"
                />
              </svg>
              <span className="altertable-chart-key-label">
                {comparisonLabel}
              </span>
            </li>
          )}
        </ul>
      )}
      <div ref={frameRef} className="altertable-chart-frame" style={{ height }}>
        {layout && size && (
          <>
            <svg
              className="altertable-chart-svg"
              width={size.width}
              height={height}
              aria-hidden="true"
              focusable="false"
            >
              <ChartPlot
                layout={layout}
                data={data}
                references={references}
                highlighted={highlighted}
              />
              <ChartActiveLayer
                layout={layout}
                index={shownIndex}
                peer={activeIndex === undefined}
                peerTime={
                  activeIndex === undefined &&
                  typeof link.position?.key === 'number' &&
                  link.position.source !== source
                    ? link.position.key
                    : undefined
                }
                band={data.series.some(
                  item => item.mark === 'bar' && !hidden.has(item.id)
                )}
                inspection={inspection}
              />
            </svg>
            {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- An application role owns its arrow keys and pointer input; the linter does not count it as interactive. */}
            <div
              role="application"
              // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- As above.
              tabIndex={0}
              aria-label={ariaLabel}
              aria-roledescription="chart"
              aria-describedby={readout ? `${source}-readout` : undefined}
              data-atbl-focus="inset"
              className="altertable-chart-surface"
              data-actionable={actions.length > 0 || undefined}
              data-zoomable={
                (data.scale === 'time' && data.keys.length > 2) || undefined
              }
              style={{
                left: layout.plot.left,
                top: layout.plot.top,
                width: layout.plot.right - layout.plot.left,
                height: layout.plot.bottom - layout.plot.top,
              }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={() => {
                pointer.current = null;
                clear();
              }}
              onPointerLeave={event => {
                if (event.pointerType === 'mouse' && !pointer.current) clear();
              }}
              onDoubleClick={() => zoom && zoomTo(null)}
              onContextMenu={event => {
                if (actions.length)
                  openExplorationMenu(menuTrigger, event, {
                    x: event.clientX,
                    y: event.clientY,
                  });
              }}
              onKeyDown={onKeyDown}
              onFocus={event => {
                if (
                  event.target === event.currentTarget &&
                  inspection.kind === 'idle' &&
                  !event.currentTarget.matches(':hover') &&
                  layout.end > layout.start
                )
                  inspect({ kind: 'keyboard', index: layout.end - 1 });
              }}
              onBlur={clear}
            />
            {activeIndex !== undefined && (
              <ChartTooltip
                frame={frameRef}
                layout={layout}
                data={data}
                index={activeIndex}
                hidden={hidden}
                comparisonLabel={comparisonLabel}
                touch={inspection.kind === 'pointer' && inspection.touch}
                hint={
                  actions.length
                    ? (getPrimaryExplorationAction(actions)?.label ??
                      'Click for actions')
                    : undefined
                }
              />
            )}
            {zoom && (
              <button
                type="button"
                className="altertable-chart-reset"
                data-atbl-focus="ring"
                data-atbl-control="default"
                onClick={() => zoomTo(null)}
              >
                Reset zoom
              </button>
            )}
          </>
        )}
        {data.keys.length === 0 && (
          <p className="altertable-chart-empty">No data</p>
        )}
        {itemActions && (
          <MenuTrigger>
            <MenuButton
              ref={menuTrigger}
              className="altertable-chart-menu-anchor"
              aria-label={`${actionRow === undefined ? ariaLabel : sampleLabel(data, activeIndex ?? 0)} actions`}
              excludeFromTabOrder
              style={
                layout && activeIndex !== undefined
                  ? {
                      left: layout.x[activeIndex],
                      top: layout.plot.top,
                    }
                  : undefined
              }
            />
            <ExplorationActionMenu
              actions={actions}
              ariaLabel={`${actionRow === undefined ? ariaLabel : sampleLabel(data, activeIndex ?? 0)} actions`}
              triggerRef={menuTrigger}
            />
          </MenuTrigger>
        )}
      </div>
      <span
        id={`${source}-readout`}
        className="altertable-visually-hidden"
        aria-live="polite"
      >
        {readout}
      </span>
      {chartActions.feedback}
    </figure>
  );
}

function useLinkState(store: ChartLinkStore | undefined) {
  return useSyncExternalStore(
    store?.subscribe ?? noSubscribe,
    () => store?.read() ?? idleLink,
    () => idleLink
  );
}
const idleLink = { position: null, series: null, zoom: null } as const;
function noSubscribe() {
  return () => {};
}

type FrameSize = { width: number; measure: (text: string) => number };

/** The frame's width and a text measure in its axis font, kept current on resize. */
function useFrameSize(
  frame: RefObject<ComponentRef<'div'> | null>
): FrameSize | null {
  const [size, setSize] = useState<FrameSize | null>(null);
  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    const target = element;
    const style = getComputedStyle(target);
    const font = `${style.getPropertyValue('--atbl-chart-axis-font-size') || '12px'} ${style.fontFamily}`;
    const context = document.createElement('canvas').getContext('2d');
    const widths = new Map<string, number>();
    function measure(text: string) {
      let width = widths.get(text);
      if (width === undefined) {
        if (context) {
          context.font = font;
          width = context.measureText(text).width;
        } else width = text.length * 7;
        widths.set(text, width);
      }
      return width;
    }
    function update() {
      const width = Math.floor(target.getBoundingClientRect().width);
      setSize(current =>
        current?.width === width ? current : { width, measure }
      );
    }
    update();
    const observer = new ResizeObserver(update);
    observer.observe(target);
    return () => observer.disconnect();
  }, [frame]);
  return size;
}

/** The sample a linked chart points at: the same category, or the nearest time within one interval. */
function peerSample<Row>(
  data: ChartData<Row>,
  key: number | string | undefined
): number | undefined {
  if (key === undefined) return undefined;
  if (data.scale === 'category') {
    const index = data.keys.indexOf(key);
    return index < 0 ? undefined : index;
  }
  if (typeof key !== 'number') return undefined;
  let best: number | undefined;
  let distance = Infinity;
  let low = 0;
  let high = data.keys.length - 1;
  while (low <= high) {
    const middle = (low + high) >>> 1;
    const candidate = data.keys[middle] as number;
    const gap = Math.abs(candidate - key);
    if (gap < distance) {
      distance = gap;
      best = middle;
    }
    if (candidate < key) low = middle + 1;
    else high = middle - 1;
  }
  return distance <= data.interval / 2 ? best : undefined;
}

function summarize<Row>(
  data: ChartData<Row>,
  index: number,
  hidden: ReadonlySet<string>
) {
  return data.series
    .filter(item => !hidden.has(item.id))
    .map(item => {
      const value = item.values[index] ?? NaN;
      const text = `${item.label} ${Number.isFinite(value) ? item.format(value) : 'no data'}`;
      const change = changeText(item, index);
      return change ? `${text} (${change} vs previous)` : text;
    })
    .join(', ');
}

/** "+12.4%" from the comparison value to the current one, or null when either is missing. */
function changeText(series: SeriesData, index: number): string | null {
  const value = series.values[index] ?? NaN;
  const before = series.previous?.[index] ?? NaN;
  if (!Number.isFinite(value) || !Number.isFinite(before) || before === 0)
    return null;
  const change = (value - before) / Math.abs(before);
  const rounded = Math.round(change * 1000) / 10;
  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${Math.abs(rounded)}%`;
}

const plotLayers = ['bars', 'area', 'previous', 'line'] as const;

type ChartPlotProps<Row> = {
  layout: ChartLayout;
  data: ChartData<Row>;
  references: readonly ChartReference[] | undefined;
  highlighted: string | null;
};

/** Everything that changes with data, size, or view; inspection never re-renders it. */
const ChartPlot = memo(function ChartPlot<Row>({
  layout,
  data,
  references,
  highlighted,
}: ChartPlotProps<Row>) {
  const { plot, axes, xTicks, shapes } = layout;
  const clipId = useId();
  const startAxis = axes.find(axis => axis.side === 'start');
  const endAxis = axes.find(axis => axis.side === 'end');
  const gridAxis = startAxis ?? endAxis;
  const highlightKnown =
    highlighted !== null &&
    shapes.some(shape => shape.series.id === highlighted);
  return (
    <>
      <defs>
        <clipPath id={`${clipId}-plot`}>
          <rect
            x={plot.left}
            y={plot.top - 4}
            width={plot.right - plot.left}
            height={plot.bottom - plot.top + 8}
          />
        </clipPath>
        {shapes.map(
          ({ series }, index) =>
            series.mark === 'area' && (
              <linearGradient
                key={series.id}
                id={`${clipId}-fill-${index}`}
                gradientUnits="userSpaceOnUse"
                x1="0"
                x2="0"
                y1={plot.top}
                y2={plot.bottom}
              >
                <stop
                  offset="0"
                  stopColor={series.color}
                  stopOpacity={series.stack ? 0.55 : 0.28}
                />
                <stop
                  offset="1"
                  stopColor={series.color}
                  stopOpacity={series.stack ? 0.35 : 0.02}
                />
              </linearGradient>
            )
        )}
      </defs>
      <g className="altertable-chart-grid">
        {gridAxis?.ticks.map(tick => (
          <line
            key={tick}
            x1={plot.left}
            x2={plot.right}
            y1={gridAxis.toY(tick)}
            y2={gridAxis.toY(tick)}
            data-zero={tick === 0 || undefined}
          />
        ))}
      </g>
      {startAxis && (
        <g className="altertable-chart-axis" data-side="start">
          {startAxis.ticks.map((tick, index) => (
            <text
              key={tick}
              x={plot.left - 10}
              y={startAxis.toY(tick)}
              textAnchor="end"
              dominantBaseline="central"
            >
              {startAxis.labels[index]}
            </text>
          ))}
        </g>
      )}
      {endAxis && (
        <g className="altertable-chart-axis" data-side="end">
          {endAxis.ticks.map((tick, index) => (
            <text
              key={tick}
              x={plot.right + 10}
              y={endAxis.toY(tick)}
              textAnchor="start"
              dominantBaseline="central"
            >
              {endAxis.labels[index]}
            </text>
          ))}
        </g>
      )}
      <g className="altertable-chart-axis" data-side="bottom">
        {xTicks.map(tick => (
          <g key={`${tick.x}:${tick.label}`}>
            <line
              x1={tick.x}
              x2={tick.x}
              y1={plot.bottom}
              y2={plot.bottom + 5}
            />
            <text x={tick.labelX} y={plot.bottom + 19} textAnchor="middle">
              {tick.label}
            </text>
          </g>
        ))}
      </g>
      <g clipPath={`url(#${clipId}-plot)`}>
        {/* Bars sit behind fills, and lines on top, whatever the series order. */}
        {plotLayers.map(layer =>
          shapes.map((shape, index) => {
            const d = shape[layer];
            if (!d) return null;
            const { series } = shape;
            return (
              <path
                key={`${layer}:${series.id}`}
                className={`altertable-chart-${layer}`}
                data-dimmed={
                  highlightKnown && highlighted !== series.id ? true : undefined
                }
                d={d}
                style={{ color: series.color }}
                fill={
                  layer === 'area' ? `url(#${clipId}-fill-${index})` : undefined
                }
              />
            );
          })
        )}
      </g>
      {references?.map(reference => {
        const axis =
          (reference.axis === 'end' ? endAxis : startAxis) ?? gridAxis;
        if (!axis) return null;
        const y = axis.toY(reference.value);
        if (y < plot.top || y > plot.bottom) return null;
        return (
          <g
            key={`${reference.label}:${reference.value}`}
            className="altertable-chart-reference"
          >
            <line x1={plot.left} x2={plot.right} y1={y} y2={y} />
            <text x={plot.right - 4} y={y - 6} textAnchor="end">
              {reference.label}
            </text>
          </g>
        );
      })}
      <ChartCallouts
        layout={layout}
        data={data}
        highlighted={highlightKnown ? highlighted : null}
      />
    </>
  );
}) as <Row>(props: ChartPlotProps<Row>) => ReactNode;

type ChartCalloutsProps<Row> = {
  layout: ChartLayout;
  data: ChartData<Row>;
  highlighted: string | null;
};

/** Value labels at the lowest, highest, or latest sample, placed clear of the line. */
function ChartCallouts<Row>({ layout, highlighted }: ChartCalloutsProps<Row>) {
  const { plot, x, start, end } = layout;
  const labels: ReactNode[] = [];
  for (const shape of layout.shapes) {
    const { series, y } = shape;
    if (!series.callouts.length || (!shape.line && !shape.bars)) continue;
    const found = calloutSamples(series.top, start, end);
    const placed = new Set<number>();
    // The latest value wins where callouts coincide, since it reads in the series color.
    for (const kind of ['last', 'max', 'min'] as const) {
      const index = found[kind];
      if (
        index === undefined ||
        !series.callouts.includes(kind) ||
        placed.has(index)
      )
        continue;
      placed.add(index);
      const px = x[index] ?? 0;
      const py = y[index] ?? 0;
      const neighbor = y[index - 1] ?? y[index + 1] ?? py;
      const below =
        kind === 'min' ||
        (kind === 'last' && neighbor < py - 1 && py < plot.bottom - 28) ||
        py < plot.top + 22;
      const anchor =
        px > plot.right - 36 ? 'end' : px < plot.left + 36 ? 'start' : 'middle';
      labels.push(
        <g
          key={`${series.id}:${kind}`}
          className="altertable-chart-callout"
          data-kind={kind}
          data-dimmed={
            highlighted !== null && highlighted !== series.id ? true : undefined
          }
          style={{ color: series.color }}
        >
          <circle cx={px} cy={py} r={4} />
          <text
            x={px + (anchor === 'end' ? 4 : anchor === 'start' ? -4 : 0)}
            y={below ? py + 22 : py - 12}
            textAnchor={anchor}
            dominantBaseline={below ? 'hanging' : 'auto'}
          >
            {series.format(series.values[index] ?? 0)}
          </text>
        </g>
      );
    }
  }
  return <g>{labels}</g>;
}

type ChartActiveLayerProps = {
  layout: ChartLayout;
  index: number | undefined;
  /** Another linked chart points here: mark the place without a tooltip. */
  peer: boolean;
  /** A linked chart's time, when it falls between this chart's samples. */
  peerTime: number | undefined;
  band: boolean;
  inspection: Inspection;
};

function ChartActiveLayer({
  layout,
  index,
  peer,
  peerTime,
  band,
  inspection,
}: ChartActiveLayerProps) {
  const { plot } = layout;
  if (inspection.kind === 'selecting') {
    const left = Math.max(plot.left, Math.min(inspection.from, inspection.to));
    const right = Math.min(
      plot.right,
      Math.max(inspection.from, inspection.to)
    );
    return (
      <rect
        className="altertable-chart-selection"
        x={left}
        y={plot.top}
        width={Math.max(0, right - left)}
        height={plot.bottom - plot.top}
      />
    );
  }
  const px =
    index !== undefined
      ? layout.x[index]
      : peerTime !== undefined && layout.timeToX
        ? layout.timeToX(peerTime)
        : undefined;
  if (px === undefined || px < plot.left - 1 || px > plot.right + 1)
    return null;
  return (
    <g
      className="altertable-chart-active"
      data-peer={peer || undefined}
      data-atbl-internal-linked-cursor={peer || undefined}
    >
      {band && layout.band > 2 ? (
        <rect
          className="altertable-chart-band"
          x={px - layout.band / 2}
          y={plot.top}
          width={layout.band}
          height={plot.bottom - plot.top}
        />
      ) : (
        <line
          className="altertable-chart-crosshair"
          x1={px}
          x2={px}
          y1={plot.top}
          y2={plot.bottom}
        />
      )}
      {index !== undefined &&
        layout.shapes.map(shape => {
          if (!shape.line) return null;
          const py = shape.y[index] ?? NaN;
          if (!Number.isFinite(py)) return null;
          return (
            <circle
              key={shape.series.id}
              className="altertable-chart-dot"
              cx={px}
              cy={py}
              r={4.5}
              style={{ color: shape.series.color }}
            />
          );
        })}
    </g>
  );
}

type ChartTooltipProps<Row> = {
  frame: RefObject<ComponentRef<'div'> | null>;
  layout: ChartLayout;
  data: ChartData<Row>;
  index: number;
  hidden: ReadonlySet<string>;
  comparisonLabel: string;
  touch: boolean;
  hint: string | undefined;
};

/** One tooltip per chart, beside the inspected sample and clear of the pointer. */
function ChartTooltip<Row>({
  frame,
  layout,
  data,
  index,
  hidden,
  comparisonLabel,
  touch,
  hint,
}: ChartTooltipProps<Row>) {
  const px = layout.x[index] ?? 0;
  const {
    // oxlint-disable-next-line typescript/unbound-method -- Floating UI binds these setters.
    refs: { setFloating, setPositionReference },
    floatingStyles,
    update,
  } = useFloating({
    placement: touch ? 'top' : 'right-start',
    strategy: 'fixed',
    middleware: [
      offset(touch ? 12 : { mainAxis: 16, crossAxis: 0 }),
      flip({ fallbackPlacements: ['left-start', 'top', 'bottom'] }),
      shift({ padding: 8 }),
    ],
  });
  useLayoutEffect(() => {
    setPositionReference({
      getBoundingClientRect() {
        const rect = frame.current?.getBoundingClientRect();
        return new DOMRect(
          (rect?.left ?? 0) + px,
          (rect?.top ?? 0) + layout.plot.top,
          0,
          0
        );
      },
    });
    update();
  }, [setPositionReference, update, frame, px, layout.plot.top]);
  const shown = data.series.filter(item => !hidden.has(item.id));
  const showComparison = shown.some(item => item.previous);
  return (
    <FloatingPortal>
      <TooltipSurface
        ref={setFloating}
        role="tooltip"
        className="altertable-chart-tooltip"
        style={floatingStyles}
      >
        <span className="altertable-chart-tooltip-title">
          {sampleLabel(data, index)}
        </span>
        <span className="altertable-chart-tooltip-rows">
          {shown.map(item => {
            const value = item.values[index] ?? NaN;
            const before = item.previous?.[index] ?? NaN;
            const change = changeText(item, index);
            return (
              <span key={item.id} className="altertable-chart-tooltip-row">
                <span
                  className="altertable-chart-tooltip-swatch"
                  data-mark={item.mark}
                  style={{ color: item.color }}
                />
                <span className="altertable-chart-tooltip-label">
                  {item.label}
                </span>
                <span className="altertable-chart-tooltip-value">
                  {Number.isFinite(value) ? item.format(value) : '—'}
                </span>
                {showComparison && item.previous && (
                  <span className="altertable-chart-tooltip-previous">
                    <span>
                      {comparisonLabel}{' '}
                      {Number.isFinite(before) ? item.format(before) : '—'}
                    </span>
                    {change && (
                      <span
                        className="altertable-chart-change"
                        data-direction={
                          change.startsWith('+')
                            ? 'up'
                            : change.startsWith('−')
                              ? 'down'
                              : 'flat'
                        }
                      >
                        {change}
                      </span>
                    )}
                  </span>
                )}
              </span>
            );
          })}
        </span>
        {hint && <span className="altertable-chart-tooltip-hint">{hint}</span>}
      </TooltipSurface>
    </FloatingPortal>
  );
}
