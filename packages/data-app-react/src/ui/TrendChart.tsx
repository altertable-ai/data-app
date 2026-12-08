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
  type Dispatch,
  type ReactNode,
  type RefObject,
  type PointerEvent,
  type SetStateAction,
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
import { validateValueChartItems } from './chart-data.ts';
import {
  ChartArea,
  ChartLine,
  ChartDot,
  ChartXAxis,
  ChartYAxis,
  ChartGrid,
} from './chart-primitives.tsx';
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

/** Long series render sample controls only near the visible scroll window. */
const VIRTUALIZE_AFTER_SAMPLES = 200;

type SampleRange = { start: number; end: number };

/** The samples within one viewport of the visible scroll window, measured before paint. */
function useVisibleSamples(
  scrollport: RefObject<ComponentRef<'div'> | null>,
  count: number
): SampleRange {
  const enabled = count > VIRTUALIZE_AFTER_SAMPLES;
  // Long series render no samples until measured, which happens before paint.
  const [range, setRange] = useState<SampleRange>({ start: count, end: count });
  useLayoutEffect(() => {
    const element = scrollport.current;
    const plot = element?.firstElementChild;
    if (!enabled || !element || !plot) return;
    let frame = 0;
    function measure() {
      frame = 0;
      const sample = plot!.getBoundingClientRect().width / count;
      if (!sample) return;
      const overscan = Math.ceil(element!.clientWidth / sample);
      const first = Math.floor(element!.scrollLeft / sample) - overscan;
      const last =
        Math.ceil((element!.scrollLeft + element!.clientWidth) / sample) +
        overscan;
      const next = { start: Math.max(0, first), end: Math.min(count, last) };
      setRange(current =>
        current.start === next.start && current.end === next.end
          ? current
          : next
      );
    }
    function schedule() {
      frame ||= requestAnimationFrame(measure);
    }
    measure();
    element.addEventListener('scroll', schedule, { passive: true });
    const observer = new ResizeObserver(schedule);
    observer.observe(element);
    return () => {
      cancelAnimationFrame(frame);
      element.removeEventListener('scroll', schedule);
      observer.disconnect();
    };
  }, [scrollport, count, enabled]);
  return enabled
    ? { start: Math.min(range.start, count), end: Math.min(range.end, count) }
    : { start: 0, end: count };
}

function LinkedTrendCursor({
  cursor,
  items,
}: {
  cursor: LinkedChartCursor;
  items: readonly CartesianChartItem[];
}) {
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
  /** Rendered samples; the rest keep their width as spacers. */
  range: SampleRange;
  unit: string;
  formatValue: (value: number) => string;
  itemActions: CartesianChartProps<Row>['itemActions'];
  actions: ReturnType<typeof useChartActions>['actions'];
  setActiveIndex: Dispatch<SetStateAction<number | undefined>>;
  onInspectAction: (event: ReactMouseEvent<HTMLDivElement>) => void;
  'aria-describedby'?: string;
};

/** Hit targets and tooltips stay mounted while the pointer moves between samples. */
const TrendChartItems = memo(function TrendChartItems<
  Row extends CartesianChartItem,
>({
  items,
  range,
  unit,
  formatValue,
  itemActions,
  actions: chartActions,
  setActiveIndex,
  onInspectAction,
  'aria-describedby': describedBy,
}: TrendChartItemsProps<Row>) {
  const menuTriggers = useRef(new Map<string, ComponentRef<'button'>>());
  // Keep a focused sample mounted when the window scrolls away from it.
  const [focused, setFocused] = useState<number>();
  const start = Math.min(range.start, focused ?? range.start);
  const end = Math.max(range.end, focused == null ? 0 : focused + 1);
  return (
    <div
      className="altertable-trend-points"
      aria-describedby={describedBy}
      onClickCapture={onInspectAction}
      onContextMenuCapture={onInspectAction}
      onFocusCapture={event => {
        const index = event.target
          .closest('[data-atbl-internal-sample-index]')
          ?.getAttribute('data-atbl-internal-sample-index');
        setFocused(index == null ? undefined : Number(index));
      }}
      onBlurCapture={event => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setFocused(undefined);
      }}
    >
      {start > 0 && <SampleSpacer count={start} />}
      {items.slice(start, end).map((item, offset) => {
        const index = start + offset;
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
              data-atbl-internal-sample-index={index}
            >
              <ChartTooltip
                variant="chart"
                mouseHover={false}
                followCursor={false}
                onOpenChange={open =>
                  setActiveIndex(current =>
                    open ? index : current === index ? undefined : current
                  )
                }
                content={
                  <>
                    <strong>{item.label}</strong>
                    <span>{value}</span>
                  </>
                }
                className="altertable-chart-column"
              >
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
                    <span className="altertable-trend-label">{item.label}</span>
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
                      <span className="altertable-trend-label">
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
                    <span className="altertable-trend-label">{item.label}</span>
                  </button>
                )}
              </ChartTooltip>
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
      {end < items.length && <SampleSpacer count={items.length - end} />}
    </div>
  );
}) as <Row extends CartesianChartItem>(
  props: TrendChartItemsProps<Row>
) => ReactNode;

type SamplePoints = RefObject<Map<number, { x: number; y: number }>>;

/** One dot for the highlighted sample, placed from the positions the plot recorded. */
function TrendHighlight({
  index,
  points,
  items,
}: {
  index: number | undefined;
  points: SamplePoints;
  /** New items move the plotted positions. */
  items: readonly unknown[];
}) {
  const dot = useRef<SVGGElement>(null);
  useLayoutEffect(() => {
    const point = index == null ? undefined : points.current.get(index);
    if (point)
      dot.current?.setAttribute(
        'transform',
        `translate(${point.x}, ${point.y})`
      );
    dot.current?.toggleAttribute('data-visible', !!point);
  }, [index, points, items]);
  return (
    <svg className="altertable-trend-highlight">
      <g ref={dot}>
        <ChartDot cx={0} cy={0} active />
      </g>
    </svg>
  );
}

/** Holds the width of samples outside the rendered window. */
function SampleSpacer({ count }: { count: number }) {
  return (
    <div
      aria-hidden="true"
      style={{ flex: `${count} ${count} 0%`, minWidth: count * 36 }}
    />
  );
}

/** Ordered, equally spaced samples; negative values share an explicit zero baseline. */
export function TrendChart<Row extends CartesianChartItem>({
  items,
  unit,
  ariaLabel,
  formatValue = formatNumber,
  kind,
  itemActions,
  cursorGroup,
  horizontalGrid = true,
}: CartesianChartProps<Row> & { kind: 'line' | 'area' }) {
  validateValueChartItems(kind, items);
  const Plot = kind === 'area' ? RechartsAreaChart : RechartsLineChart;
  const chartActions = useChartActions();
  const cursor = useLinkedChartCursor(cursorGroup);
  const [activeIndex, setActiveIndex] = useState<number>();
  const [nearestIndex, setNearestIndex] = useState<number>();
  const [mouseVisible, setMouseVisible] = useState(false);
  const mouseVisibleRef = useRef(false);
  const nearest = useRef<number | undefined>(undefined);
  const points = useRef(new Map<number, { x: number; y: number }>());
  const plotRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const highlightedIndex = mouseVisible ? nearestIndex : activeIndex;
  const scrollport = useChartScrollToEnd(items);
  // Measured after scrolling to the end, so the first paint shows the latest samples.
  const range = useVisibleSamples(scrollport, items.length);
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
        height={220}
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
  function inspectNearest(event: PointerEvent<HTMLSpanElement>) {
    if (event.pointerType !== 'mouse') return;
    const matrix = plotRef.current?.querySelector('svg')?.getScreenCTM();
    if (!matrix) return;
    let distance = Infinity;
    let selected: number | undefined;
    const viewport = scrollport.current?.getBoundingClientRect();
    const overLabels =
      event.clientY >=
      (plotRef.current?.getBoundingClientRect().top ?? 0) + 220;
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
    setNearestIndex(selected);
    cursor.setTime(selected == null ? undefined : items[selected]?.time);
  }
  const inspectAction = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      if (
        !mouseVisibleRef.current ||
        nearest.current == null ||
        !(event.target instanceof Element)
      )
        return;
      if (
        event.clientY >=
        (plotRef.current?.getBoundingClientRect().top ?? 0) + 220
      )
        return;
      if (event.type === 'click' && event.detail === 0) return;
      if (
        event.type === 'contextmenu' &&
        event.clientX === 0 &&
        event.clientY === 0
      )
        return;
      const target = event.target.closest('.altertable-trend-point');
      const selected = plotRef.current?.querySelector<HTMLButtonElement>(
        `[data-atbl-internal-sample-index="${nearest.current}"] .altertable-trend-point`
      );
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
    <section
      className="altertable-trend-chart"
      aria-label={ariaLabel}
      onPointerLeave={cursor.reset}
      onKeyDownCapture={cursor.reset}
      onPointerDownCapture={event => {
        if (event.pointerType !== 'mouse') cursor.reset();
      }}
    >
      {items.length === 0 && <span>No data</span>}
      {items.length > 0 && (
        <>
          <div className="altertable-trend-scroll" ref={scrollport}>
            <div
              className="altertable-trend-plot"
              ref={plotRef}
              style={{ minWidth: items.length * 40 }}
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
                touchInspection={false}
                boundaryRefs={[canvasRef, scrollport]}
                onPointerEnter={inspectNearest}
                onPointerMove={inspectNearest}
                onPointerLeave={cursor.reset}
                onOpenChange={open => {
                  mouseVisibleRef.current = open;
                  setMouseVisible(open);
                }}
                anchorRect={() => {
                  const point = screenPoint(nearest.current);
                  return point ? new DOMRect(point.x, point.y, 0, 0) : null;
                }}
                content={
                  nearestIndex == null || !items[nearestIndex] ? null : (
                    <>
                      <strong>{items[nearestIndex].label}</strong>
                      <span>
                        {formatValue(items[nearestIndex].value)} {unit}
                      </span>
                    </>
                  )
                }
              >
                <TrendChartItems
                  items={items}
                  range={range}
                  unit={unit}
                  formatValue={formatValue}
                  itemActions={itemActions}
                  actions={chartActions.actions}
                  setActiveIndex={setActiveIndex}
                  onInspectAction={inspectAction}
                />
              </ChartTooltip>
            </div>
          </div>
        </>
      )}
      {chartActions.feedback}
    </section>
  );
}
