import { formatNumber } from '@altertable/data-app/format';
import {
  Fragment,
  memo,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type RefObject,
  type PointerEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import {
  AreaChart as RechartsAreaChart,
  Curve,
  LineChart as RechartsLineChart,
  ReferenceLine,
  type CurveProps,
} from 'recharts';

import type { CartesianChartItem, CartesianChartProps } from './chart-data.ts';
import { useValueChartItems } from './chart-data.ts';
import {
  ChartArea,
  ChartLine,
  ChartDot,
  ChartXAxis,
  ChartYAxis,
  ChartGrid,
} from './chart-primitives.tsx';
import {
  sampleAt,
  sampleElement,
  SampleSpacer,
  useRenderedSamples,
  useVisibleSamples,
  VIRTUALIZE_AFTER_SAMPLES,
  type SampleRange,
} from './chart-sample-window.tsx';
import { dayAxisLabels, dayTickIndices, isDaySeries } from './chart-time.ts';
import { ChartTooltip } from './ChartTooltip.tsx';
import {
  ExplorationActionControl,
  useChartActions,
  explorationMenuEvents,
  ExplorationActionMenu,
  getPrimaryExplorationAction,
} from './ExplorationActionControl.tsx';
import { MenuButton, MenuTrigger } from './Menu.tsx';
import {
  type LinkedChartCursor,
  useLinkedChartCursor,
  useLinkedCursorValue,
} from './use-chart-cursor-group.tsx';
import { useChartScrollToEnd } from './use-chart-scroll-to-end.ts';

type LinkedTrendCursorProps = {
  cursor: LinkedChartCursor;
  items: readonly CartesianChartItem[];
};

function LinkedTrendCursor({ cursor, items }: LinkedTrendCursorProps) {
  const id = useLinkedCursorValue(cursor, time =>
    time == null ? undefined : items.find(item => item.time === time)?.id
  );
  return id == null ? null : (
    <ReferenceLine
      x={id}
      stroke="var(--atbl-muted)"
      strokeOpacity={0.3}
      pointerEvents="none"
      data-atbl-internal-linked-cursor="true"
    />
  );
}

type TrendChartItemsProps<Row extends CartesianChartItem> = {
  items: readonly Row[];
  /** Axis ticks derived from item times, drawn in place of item labels. */
  ticks: readonly (string | undefined)[] | null;
  /** Matches the sample controls' CSS minimum width. */
  sampleMinWidth: number;
  /** Rendered samples; the rest keep their width as spacers. */
  range: SampleRange;
  unit: string;
  formatValue: (value: number) => string;
  itemActions: CartesianChartProps<Row>['itemActions'];
  actions: ReturnType<typeof useChartActions>['actions'];
  onInspectAction: (event: ReactMouseEvent<ComponentRef<'div'>>) => void;
};

/** Hit targets stay mounted while the pointer moves between samples. */
const TrendChartItems = memo(function TrendChartItems<
  Row extends CartesianChartItem,
>({
  items,
  ticks,
  sampleMinWidth,
  range,
  unit,
  formatValue,
  itemActions,
  actions: chartActions,
  onInspectAction,
}: TrendChartItemsProps<Row>) {
  const menuTriggers = useRef(new Map<string, ComponentRef<'button'>>());
  const { start, end, sampleProps, focusEvents } = useRenderedSamples(range);
  return (
    <div
      className="altertable-trend-points"
      onClickCapture={onInspectAction}
      onContextMenuCapture={onInspectAction}
      {...focusEvents}
    >
      <SampleSpacer count={start} minWidth={sampleMinWidth} />
      {items.slice(start, end).map((item, offset) => {
        const index = start + offset;
        const tick = ticks?.[index];
        const value = `${formatValue(item.value)} ${unit}`;
        const declaredActions = itemActions?.(item) ?? [];
        const actions = chartActions(declaredActions, item.label, value);
        const action = getPrimaryExplorationAction(actions);
        const menuTrigger: RefObject<ComponentRef<'button'> | null> = {
          get current() {
            return menuTriggers.current.get(item.id) ?? null;
          },
        };
        return (
          <Fragment key={item.id}>
            <div
              className="altertable-chart-item-actions"
              {...sampleProps(index)}
            >
              <span className="altertable-chart-column">
                {action ? (
                  <button
                    data-atbl-focus="ring"
                    data-atbl-control="action"
                    type="button"
                    className="altertable-trend-point"
                    aria-label={`${item.label}: ${value}. ${action.label}`}
                    {...explorationMenuEvents(menuTrigger)}
                    onClick={event => action.onSelect(event.currentTarget)}
                  >
                    <span className="altertable-trend-hit" />
                    <span
                      className="altertable-trend-label"
                      data-replaced={ticks ? '' : undefined}
                    >
                      {item.label}
                    </span>
                  </button>
                ) : actions.length > 1 ? (
                  <MenuTrigger>
                    <MenuButton
                      {...explorationMenuEvents(menuTrigger)}
                      ref={element => {
                        if (element) menuTriggers.current.set(item.id, element);
                        else menuTriggers.current.delete(item.id);
                      }}
                      className="altertable-trend-point"
                      aria-label={`${item.label}: ${value}. Actions`}
                    >
                      <span className="altertable-trend-hit" />
                      <span
                        className="altertable-trend-label"
                        data-replaced={ticks ? '' : undefined}
                      >
                        {item.label}
                      </span>
                    </MenuButton>
                    <ExplorationActionMenu
                      actions={actions}
                      ariaLabel={`${item.label} actions`}
                      triggerRef={menuTrigger}
                    />
                  </MenuTrigger>
                ) : (
                  <button
                    data-atbl-focus="ring"
                    data-atbl-control="default"
                    type="button"
                    tabIndex={-1}
                    className="altertable-trend-point"
                    aria-label={`${item.label}: ${value}`}
                  >
                    <span className="altertable-trend-hit" />
                    <span
                      className="altertable-trend-label"
                      data-replaced={ticks ? '' : undefined}
                    >
                      {item.label}
                    </span>
                  </button>
                )}
                {tick && (
                  <span
                    className="altertable-trend-tick"
                    aria-hidden="true"
                    data-edge={
                      index === 0
                        ? 'start'
                        : index === items.length - 1
                          ? 'end'
                          : undefined
                    }
                  >
                    {tick}
                  </span>
                )}
              </span>
              {action && (
                <ExplorationActionControl
                  contextOnly={declaredActions.length === 1}
                  indicator="chevron"
                  ref={element => {
                    if (element) menuTriggers.current.set(item.id, element);
                    else menuTriggers.current.delete(item.id);
                  }}
                  actions={actions}
                  ariaLabel={`${item.label} actions`}
                  hidePrimary={Boolean(action)}
                />
              )}
            </div>
          </Fragment>
        );
      })}
      <SampleSpacer count={items.length - end} minWidth={sampleMinWidth} />
    </div>
  );
}) as <Row extends CartesianChartItem>(
  props: TrendChartItemsProps<Row>
) => ReactNode;

/** Matches the sample controls' CSS minimum widths. */
const SAMPLE_MIN_WIDTH = 36;
const COMPACT_SAMPLE_MIN_WIDTH = 4;

type SamplePoints = RefObject<Map<number, { x: number; y: number }>>;

type TrendHighlightProps = {
  index: number | undefined;
  points: SamplePoints;
  /** New items move the plotted positions. */
  items: readonly unknown[];
};

/** One dot for the highlighted sample, placed from the positions the plot recorded. */
function TrendHighlight({ index, points, items }: TrendHighlightProps) {
  const dot = useRef<ComponentRef<'g'>>(null);
  useLayoutEffect(() => {
    const group = dot.current;
    const layer = group?.ownerSVGElement;
    const plot = layer?.parentElement?.querySelector('svg.recharts-surface');
    const sample = index == null ? undefined : points.current.get(index);
    // Positions are in the plot's coordinates; map them through the screen,
    // since the two layers may differ by a subpixel offset.
    const toLayer = layer?.getScreenCTM()?.inverse();
    const toScreen = plot instanceof SVGSVGElement && plot.getScreenCTM();
    const point =
      sample &&
      toLayer &&
      toScreen &&
      new DOMPoint(sample.x, sample.y)
        .matrixTransform(toScreen)
        .matrixTransform(toLayer);
    if (point)
      group?.setAttribute('transform', `translate(${point.x}, ${point.y})`);
    group?.toggleAttribute('data-visible', !!point);
  }, [index, points, items]);
  return (
    <svg className="altertable-trend-highlight">
      <g ref={dot}>
        <ChartDot cx={0} cy={0} active />
      </g>
    </svg>
  );
}

/** Ordered, equally spaced samples; negative values share an explicit zero baseline. */
export function TrendChart<Row extends CartesianChartItem>({
  items: suppliedItems,
  unit,
  ariaLabel,
  formatValue = formatNumber,
  kind,
  itemActions,
  cursorGroup,
  horizontalGrid = true,
}: CartesianChartProps<Row> & { kind: 'line' | 'area' }) {
  const items = useValueChartItems(kind, ariaLabel, suppliedItems);
  const Plot = kind === 'area' ? RechartsAreaChart : RechartsLineChart;
  const chartActions = useChartActions();
  const cursor = useLinkedChartCursor(cursorGroup);
  const [highlightedIndex, setHighlightedIndex] = useState<number>();
  // Touch inspects the tapped sample at the tap, without the mouse anchor.
  const [touchInspection, setTouchInspection] = useState(false);
  const inspectingRef = useRef(false);
  const nearest = useRef<number | undefined>(undefined);
  const points = useRef(new Map<number, { x: number; y: number }>());
  const plotRef = useRef<ComponentRef<'div'>>(null);
  const canvasRef = useRef<ComponentRef<'div'>>(null);
  // Sample labels start where the plot ends; the plot height follows its width.
  // Without a plot there are no samples, so no point counts as over the labels.
  function plotBottom() {
    return canvasRef.current?.getBoundingClientRect().bottom ?? Infinity;
  }
  const scrollport = useChartScrollToEnd(items);
  // Measured after scrolling to the end, so the first paint shows the latest samples.
  const range = useVisibleSamples(scrollport, items.length);
  const [plotWidth, setPlotWidth] = useState(0);
  // The plot renders only with samples, so measure it again when it mounts.
  const hasItems = items.length > 0;
  useLayoutEffect(() => {
    const plot = plotRef.current;
    if (!plot) return;
    const element = plot;
    function updateWidth() {
      setPlotWidth(element.getBoundingClientRect().width);
    }
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(element);
    return () => observer.disconnect();
  }, [hasItems]);
  const ticks = useMemo(() => {
    const times = items.map(item => item.time);
    if (!isDaySeries(times)) return null;
    return dayAxisLabels(
      times,
      dayTickIndices(times, plotWidth / items.length)
    );
  }, [items, plotWidth]);
  // Day ticks thin to fit, so samples without actions no longer need room for every label.
  const compactTimeAxis = ticks !== null && !itemActions;
  const { data, low, high } = useMemo(() => {
    const magnitude = items.reduce(
      (max, item) => Math.max(max, Math.abs(item.value)),
      1
    );
    return {
      data: items.map(item => ({
        ...item,
        plotValue: item.value / magnitude,
      })),
      low: items.reduce(
        (min, item) => Math.min(min, item.value / magnitude),
        0
      ),
      high: items.reduce(
        (max, item) => Math.max(max, item.value / magnitude),
        0
      ),
    };
  }, [items]);
  // Samples record their position; one dot shows the highlighted sample, so
  // moving between samples renders neither the plot nor every sample. Long
  // series read positions from the line itself instead of one dot per sample.
  const markSamples = items.length <= VIRTUALIZE_AFTER_SAMPLES;
  const renderSample = useCallback(
    ({ cx, cy, index }: { cx?: number; cy?: number; index?: number }) => {
      if (index != null && cx != null && cy != null)
        points.current.set(index, { x: cx, y: cy });
      return (
        <g
          key={index}
          data-atbl-internal-sample={index}
          transform={`translate(${cx}, ${cy})`}
        />
      );
    },
    []
  );
  const renderLine = useCallback(
    ({
      animationElapsedTime: _elapsed,
      isAnimating: _animating,
      isEntrance: _entrance,
      visibleLength: _visible,
      ...curve
    }: CurveProps & {
      animationElapsedTime?: number;
      isAnimating?: boolean;
      isEntrance?: boolean;
      visibleLength?: number | null;
    }) => {
      curve.points?.forEach((point, index) => {
        if (point.x != null && point.y != null)
          points.current.set(index, { x: point.x, y: point.y });
      });
      return <Curve {...curve} />;
    },
    []
  );
  // Inspection only moves the highlighted sample; keep the plot stable.
  const plot = useMemo(
    () => (
      <Plot
        data={data}
        responsive
        width="100%"
        height="100%"
        margin={{ top: 12, right: 0, bottom: 12, left: 0 }}
        accessibilityLayer={false}
        tabIndex={-1}
      >
        <ChartXAxis hide dataKey="id" scale="band" />
        <ChartYAxis hide domain={[low, high === low ? low + 1 : high]} />
        <ReferenceLine y={0} stroke="var(--atbl-border)" />
        {horizontalGrid && <ChartGrid />}
        {kind === 'area' && (
          <ChartArea
            dataKey="plotValue"
            stroke="none"
            fill="var(--atbl-chart-1)"
            dot={false}
            activeDot={false}
          />
        )}
        {markSamples ? (
          <ChartLine dataKey="plotValue" dot={renderSample} activeDot={false} />
        ) : (
          <ChartLine
            dataKey="plotValue"
            shape={renderLine}
            dot={false}
            activeDot={false}
          />
        )}
        <LinkedTrendCursor cursor={cursor} items={items} />
      </Plot>
    ),
    [
      Plot,
      data,
      low,
      high,
      horizontalGrid,
      kind,
      markSamples,
      renderSample,
      renderLine,
      cursor,
      items,
    ]
  );
  function screenPoint(index: number | undefined) {
    if (index == null) return null;
    const point = points.current.get(index);
    const matrix = plotRef.current?.querySelector('svg')?.getScreenCTM();
    return point && matrix
      ? new DOMPoint(point.x, point.y).matrixTransform(matrix)
      : null;
  }
  // Runs on every mouse event, before the tooltip inspects the result, so the
  // linked cursor follows samples that move under a still pointer.
  function inspectNearest(event: PointerEvent<ComponentRef<'span'>>) {
    if (event.pointerType !== 'mouse') return;
    const matrix = plotRef.current?.querySelector('svg')?.getScreenCTM();
    if (!matrix) return;
    let distance = Infinity;
    let selected: number | undefined;
    const viewport = scrollport.current?.getBoundingClientRect();
    const overLabels = event.clientY >= plotBottom();
    for (let index = range.start; index < range.end; index++) {
      const sample = points.current.get(index);
      if (!sample) continue;
      const point = new DOMPoint(sample.x, sample.y).matrixTransform(matrix);
      if (viewport && (point.x < viewport.left || point.x > viewport.right))
        continue;
      const candidate = overLabels
        ? Math.abs(point.x - event.clientX)
        : Math.hypot(point.x - event.clientX, point.y - event.clientY);
      if (candidate < distance) {
        distance = candidate;
        selected = index;
      }
    }
    nearest.current = selected;
    cursor.setTime(selected == null ? undefined : items[selected]?.time);
  }
  const samples = {
    // The mouse inspects the nearest dot; touch inspects the tapped column.
    at(event: PointerEvent<ComponentRef<'span'>>) {
      const touch = event.pointerType !== 'mouse';
      setTouchInspection(touch);
      if (touch) nearest.current = undefined;
      return touch
        ? sampleAt(event.target, '.altertable-chart-column')
        : nearest.current;
    },
    element: (index: number) =>
      sampleElement(plotRef.current, index)?.querySelector(
        '.altertable-chart-column'
      ) ?? null,
  };
  const inspectAction = useCallback(
    (event: ReactMouseEvent<ComponentRef<'div'>>) => {
      if (
        !inspectingRef.current ||
        nearest.current == null ||
        !(event.target instanceof Element)
      )
        return;
      if (event.clientY >= plotBottom()) return;
      if (event.type === 'click' && event.detail === 0) return;
      if (
        event.type === 'contextmenu' &&
        event.clientX === 0 &&
        event.clientY === 0
      )
        return;
      const target = event.target.closest('.altertable-trend-point');
      const selected = sampleElement(
        plotRef.current,
        nearest.current
      )?.querySelector<ComponentRef<'button'>>('.altertable-trend-point');
      if (!target || !selected || target === selected) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.type === 'click') selected.click();
      else
        selected.dispatchEvent(
          new MouseEvent('contextmenu', {
            bubbles: true,
            cancelable: true,
            button: 2,
            clientX: event.clientX,
            clientY: event.clientY,
          })
        );
    },
    []
  );
  return (
    <figure
      className="altertable-trend-chart"
      aria-label={ariaLabel}
      onPointerLeave={cursor.reset}
      onKeyDownCapture={cursor.reset}
      onPointerDownCapture={event => {
        if (event.pointerType !== 'mouse') cursor.reset();
      }}
    >
      {!hasItems && <span>No data</span>}
      {hasItems && (
        <div
          className="altertable-trend-scroll"
          ref={scrollport}
          data-time-axis={compactTimeAxis || undefined}
        >
          <div
            className="altertable-trend-plot"
            ref={plotRef}
            style={{
              minWidth:
                items.length *
                (compactTimeAxis ? COMPACT_SAMPLE_MIN_WIDTH : 40),
            }}
          >
            <div
              className="altertable-chart-canvas"
              aria-hidden="true"
              ref={canvasRef}
            >
              {plot}
              <TrendHighlight
                index={highlightedIndex}
                points={points}
                items={items}
              />
            </div>
            <ChartTooltip
              variant="chart"
              followCursor={false}
              boundaryRefs={
                touchInspection ? undefined : [canvasRef, scrollport]
              }
              samples={samples}
              onPointerEnter={inspectNearest}
              onPointerMove={inspectNearest}
              onPointerLeave={cursor.reset}
              onOpenChange={(open, index) => {
                inspectingRef.current = open;
                setHighlightedIndex(open ? index : undefined);
              }}
              anchorRect={() => {
                const point = screenPoint(nearest.current);
                return point ? new DOMRect(point.x, point.y, 0, 0) : null;
              }}
              content={index =>
                items[index] ? (
                  <>
                    <strong>{items[index].label}</strong>
                    <span>
                      {formatValue(items[index].value)} {unit}
                    </span>
                  </>
                ) : null
              }
            >
              <TrendChartItems
                items={items}
                ticks={ticks}
                sampleMinWidth={
                  compactTimeAxis ? COMPACT_SAMPLE_MIN_WIDTH : SAMPLE_MIN_WIDTH
                }
                range={range}
                unit={unit}
                formatValue={formatValue}
                itemActions={itemActions}
                actions={chartActions.actions}
                onInspectAction={inspectAction}
              />
            </ChartTooltip>
          </div>
        </div>
      )}
      {chartActions.feedback}
    </figure>
  );
}
