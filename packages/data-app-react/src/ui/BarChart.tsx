import {
  formatMetric,
  formatNumber,
  type MetricFormat,
} from '@altertable/data-app/format';
import {
  Fragment,
  memo,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  BarChart as RechartsBarChart,
  Cell,
  type BarShapeProps,
  usePlotArea,
} from 'recharts';

import {
  useValueChartItems,
  type ChartItem,
  type CartesianChartProps,
} from './chart-data.ts';
import {
  ChartBar,
  ChartGrid,
  ChartXAxis,
  ChartYAxis,
} from './chart-primitives.tsx';
import {
  sampleAt,
  sampleElement,
  SampleSpacer,
  useRenderedSamples,
  useVisibleSamples,
  type SampleRange,
} from './chart-sample-window.tsx';
import { dayAxisLabels, dayTickIndices, isDaySeries } from './chart-time.ts';
import { ChartValueFormat } from './chart-value-format.ts';
import { chartBarFill } from './chartColor.ts';
import { ChartTooltip } from './ChartTooltip.tsx';
import {
  openExplorationMenu,
  useChartActions,
  explorationMenuEvents,
  ExplorationActionMenu,
  getPrimaryExplorationAction,
} from './ExplorationActionControl.tsx';
import { AppIcon } from './icons.ts';
import { MenuButton, MenuTrigger } from './Menu.tsx';
import {
  type LinkedChartCursor,
  useLinkedChartCursor,
  useLinkedCursorValue,
} from './use-chart-cursor-group.tsx';
import { useChartScrollToEnd } from './use-chart-scroll-to-end.ts';

export type BarChartItem = ChartItem & {
  /** Milliseconds since the Unix epoch. Enables adaptive time ticks when no item actions are supplied; whole days also label the axis. */
  time?: number;
};

const longestTimeTickInterval = 14 * 24 * 60 * 60_000;
const timeTickIntervals = [
  60_000,
  2 * 60_000,
  5 * 60_000,
  10 * 60_000,
  15 * 60_000,
  30 * 60_000,
  60 * 60_000,
  2 * 60 * 60_000,
  6 * 60 * 60_000,
  12 * 60 * 60_000,
  24 * 60 * 60_000,
  2 * 24 * 60 * 60_000,
  7 * 24 * 60 * 60_000,
  longestTimeTickInterval,
];

/** Whether every item has a finite time, strictly increasing in order. */
function hasIncreasingTimes(items: readonly BarChartItem[]) {
  let previous = -Infinity;
  for (const { time } of items) {
    if (time === undefined || !Number.isFinite(time) || time <= previous)
      return false;
    previous = time;
  }
  return items.length > 0;
}

function timeTickIndices(items: readonly BarChartItem[], width: number) {
  if (items.length === 1) return new Set([0]);
  if (items.length < 2 || width <= 0) return new Set<number>();
  const firstTime = items[0]?.time;
  const lastTime = items.at(-1)?.time;
  if (firstTime === undefined || lastTime === undefined)
    return new Set<number>();
  const slotWidth = width / items.length;
  const cadence = (lastTime - firstTime) / (items.length - 1);
  const minimumInterval = Math.max(cadence, (100 / slotWidth) * cadence);
  const interval =
    timeTickIntervals.find(candidate => candidate >= minimumInterval) ??
    Math.ceil(minimumInterval / longestTimeTickInterval) *
      longestTimeTickInterval;
  const indices = new Set<number>();
  const stride = Math.max(1, Math.ceil(interval / cadence));
  const count = Math.max(
    1,
    Math.min(
      Math.floor((items.length - 1) / stride) + 1,
      Math.floor(Math.max(0, width - 60) / (stride * slotWidth)) + 1
    )
  );
  // Center the tick sequence within the supplied window so rolling windows
  // have balanced edge margins as well as a consistent interval.
  const start = Math.floor((items.length - 1 - (count - 1) * stride) / 2);
  for (let tick = 0; tick < count; tick++) {
    indices.add(start + tick * stride);
  }
  return indices;
}

export type BarChartProps<Row extends BarChartItem = BarChartItem> =
  CartesianChartProps<Row> & {
    /** Show a vertical value scale beside the bars. */
    showYAxis?: boolean;
    /** Automatically reveal the last items after updates. Disable for ranked categories. */
    scrollToEnd?: boolean;
    /** Formats the vertical axis and, unless overridden, inspected values. */
    valueFormat?: MetricFormat;
  };

type PlotBoundsObserverProps = {
  overlayRef: RefObject<ComponentRef<'div'> | null>;
};

function PlotBoundsObserver({ overlayRef }: PlotBoundsObserverProps) {
  const plot = usePlotArea();
  const left = plot?.x;
  const top = plot?.y;
  const width = plot?.width;

  useLayoutEffect(() => {
    if (
      left === undefined ||
      top === undefined ||
      width === undefined ||
      !Number.isFinite(left) ||
      !Number.isFinite(top) ||
      !Number.isFinite(width) ||
      !overlayRef.current
    )
      return;
    const overlay = overlayRef.current;
    overlay.style.top = `${top}px`;
    overlay.style.marginLeft = `${left}px`;
    overlay.style.width = `${width}px`;
    return () => {
      overlay.style.top = '';
      overlay.style.marginLeft = '';
      overlay.style.width = '';
    };
  }, [overlayRef, left, top, width]);

  return null;
}

function barElement(
  plot: Element | null,
  items: readonly BarChartItem[],
  index: number | undefined
) {
  const item = index == null ? undefined : items[index];
  return item
    ? (plot?.querySelector(
        `[data-atbl-internal-bar-id="${CSS.escape(item.id)}"]`
      ) ?? null)
    : null;
}

function minimumBarSize(value: number | null | undefined) {
  return (value ?? 0) > 0 ? 7 : 0;
}

type LinkedBarBackgroundProps = {
  cursor: LinkedChartCursor;
  time: number | undefined;
  x: number;
  y: number;
  width: number;
  height: number;
};

/** Subscribes per bar, so a peer cursor repaints two backgrounds instead of the chart. */
function LinkedBarBackground({
  cursor,
  time,
  x,
  y,
  width,
  height,
}: LinkedBarBackgroundProps) {
  const linked = useLinkedCursorValue(
    cursor,
    peerTime => time != null && peerTime === time
  );
  return (
    <g>
      {linked && (
        <rect
          x={x}
          y={y}
          width={width}
          height={height}
          fill="var(--atbl-muted)"
          fillOpacity={0.14}
          pointerEvents="none"
          aria-hidden="true"
          data-atbl-internal-linked-cursor="true"
        />
      )}
    </g>
  );
}

type BarChartItemsProps<Row extends BarChartItem> = {
  items: readonly Row[];
  /** Rendered bars; the rest keep their width as spacers. */
  range: SampleRange;
  /** The minimum width of one bar's hit target. */
  minWidth: number;
  unit: string;
  formatValue: (value: number) => string;
  itemActions: CartesianChartProps<Row>['itemActions'];
  actions: ReturnType<typeof useChartActions>['actions'];
  cursor: LinkedChartCursor;
  ticks: ReadonlySet<number> | null;
  /** Axis text derived from item times, in place of item labels. */
  axisLabels: readonly (string | undefined)[] | null;
  overlayRef: RefObject<ComponentRef<'div'> | null>;
};

/** Hit targets stay mounted while the plot highlights a bar. */
const BarChartItems = memo(function BarChartItems<Row extends BarChartItem>({
  items,
  range,
  minWidth,
  unit,
  formatValue,
  itemActions,
  actions: chartActions,
  cursor,
  ticks,
  axisLabels,
  overlayRef,
}: BarChartItemsProps<Row>) {
  const menuTriggers = useRef(new Map<string, ComponentRef<'button'>>());
  const { start, end, sampleProps, focusEvents } = useRenderedSamples(range);
  const bars = items.slice(start, end).map((item, offset) => {
    const index = start + offset;
    const value = `${formatValue(item.value)} ${unit}`;
    const actions = chartActions(itemActions?.(item) ?? [], item.label, value);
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
          onPointerMove={event => {
            if (event.pointerType === 'mouse') cursor.setTime(item.time);
          }}
        >
          <span className="altertable-chart-column">
            {action ? (
              <button
                data-atbl-focus="ring"
                data-atbl-control="action"
                type="button"
                className="altertable-selectable-bars-item"
                aria-label={`${item.label}: ${value}. ${action.label}`}
                {...explorationMenuEvents(menuTrigger)}
                onClick={event => action.onSelect(event.currentTarget)}
              >
                <span className="altertable-selectable-bars-area" />
              </button>
            ) : actions.length ? (
              <button
                type="button"
                data-atbl-focus="ring"
                data-atbl-control="action"
                className="altertable-selectable-bars-item"
                aria-label={`${item.label}: ${value}. Actions`}
                {...explorationMenuEvents(menuTrigger)}
                onClick={event => openExplorationMenu(menuTrigger, event)}
              >
                <span className="altertable-selectable-bars-area" />
              </button>
            ) : (
              <button
                data-atbl-focus="ring"
                data-atbl-control="default"
                type="button"
                tabIndex={-1}
                className="altertable-selectable-bars-item"
                aria-label={`${item.label}: ${value}`}
              >
                <span className="altertable-selectable-bars-area" />
              </button>
            )}
          </span>
          <div
            className="altertable-chart-item-label-row"
            data-time-tick={ticks?.has(index) || undefined}
            data-edge={
              !ticks
                ? undefined
                : index === 0
                  ? 'start'
                  : index === items.length - 1
                    ? 'end'
                    : undefined
            }
          >
            {actions.length ? (
              <MenuTrigger>
                <MenuButton
                  className="altertable-selectable-bars-label"
                  variant="ghost"
                  size="compact"
                  {...explorationMenuEvents(menuTrigger)}
                  ref={element => {
                    if (element) menuTriggers.current.set(item.id, element);
                    else menuTriggers.current.delete(item.id);
                  }}
                  aria-label={`${item.label}: Actions`}
                >
                  <span title={item.label}>{item.label}</span>
                  <AppIcon name="disclosure" size={12} />
                </MenuButton>
                <ExplorationActionMenu
                  actions={actions}
                  ariaLabel={item.label}
                  triggerRef={menuTrigger}
                  placement="bottom"
                />
              </MenuTrigger>
            ) : (
              <span className="altertable-selectable-bars-label">
                <span title={item.label}>
                  {axisLabels?.[index] ?? item.label}
                </span>
              </span>
            )}
          </div>
        </div>
      </Fragment>
    );
  });
  return (
    <div
      className="altertable-selectable-bars-items"
      ref={overlayRef}
      {...focusEvents}
    >
      <SampleSpacer count={start} minWidth={minWidth} />
      {bars}
      <SampleSpacer count={items.length - end} minWidth={minWidth} />
    </div>
  );
}) as <Row extends BarChartItem>(props: BarChartItemsProps<Row>) => ReactNode;

/** Nonnegative category values. Compose inside VisualizationWidget for a titled panel.
 * Owns hover/touch tooltips; no selection state or keyboard navigation. */
export function BarChart<Row extends BarChartItem>({
  items: suppliedItems,
  unit,
  ariaLabel,
  formatValue: authoredFormatValue,
  itemActions,
  cursorGroup,
  horizontalGrid = true,
  showYAxis = false,
  scrollToEnd = true,
  valueFormat,
}: BarChartProps<Row>) {
  const formatValue = useMemo(
    () =>
      authoredFormatValue ??
      (valueFormat
        ? (value: number) => formatMetric(value, valueFormat)
        : formatNumber),
    [authoredFormatValue, valueFormat]
  );
  // Keep the centered endpoint ticks inside the SVG while preserving plot height.
  const axisLabelSpace = showYAxis ? 10 : 0;
  const items = useValueChartItems('bar', ariaLabel, suppliedItems);
  const chartActions = useChartActions();
  const cursor = useLinkedChartCursor(cursorGroup);
  const [activeIndex, setActiveIndex] = useState<number>();
  const [viewportWidth, setViewportWidth] = useState(0);
  const plotRef = useRef<ComponentRef<'div'>>(null);
  const canvasRef = useRef<ComponentRef<'div'>>(null);
  const itemOverlayRef = useRef<ComponentRef<'div'>>(null);

  const data = useMemo(() => {
    if (showYAxis) return items;
    const maximum =
      items.reduce((max, item) => Math.max(max, item.value), 0) || 1;
    return items.map(item => ({ ...item, plotValue: item.value / maximum }));
  }, [items, showYAxis]);
  const hasTimeAxis = hasIncreasingTimes(items);
  const scrollport = useChartScrollToEnd(items, scrollToEnd);
  const range = useVisibleSamples(scrollport, items.length);
  const compactTimeAxis = hasTimeAxis && !itemActions;
  const minimumSlotWidth = compactTimeAxis ? 3.5 : 120;
  const plotWidth = Math.max(viewportWidth, items.length * minimumSlotWidth);
  const dayTimes = useMemo(() => {
    const times = items.map(item => item.time);
    return compactTimeAxis && isDaySeries(times) ? times : null;
  }, [compactTimeAxis, items]);
  // Day series label both ends; other cadences use calendar intervals.
  const ticks = useMemo(() => {
    if (dayTimes) return dayTickIndices(dayTimes, plotWidth / items.length, 72);
    return compactTimeAxis ? timeTickIndices(items, plotWidth) : null;
  }, [dayTimes, compactTimeAxis, items, plotWidth]);
  const axisLabels = useMemo(
    () => (dayTimes && ticks ? dayAxisLabels(dayTimes, ticks) : null),
    [dayTimes, ticks]
  );
  const linkedBackground = useCallback(
    ({ originalDataIndex, x, y, width, height }: BarShapeProps) => (
      <LinkedBarBackground
        cursor={cursor}
        time={items[originalDataIndex]?.time}
        x={x}
        y={y}
        width={width}
        height={height}
      />
    ),
    [cursor, items]
  );
  const linked = cursorGroup != null;
  // Hover only changes the highlighted cell; keep the rest of the plot stable.
  const plot = useMemo(
    () => (
      <ChartValueFormat value={valueFormat}>
        <RechartsBarChart
          data={data}
          responsive
          width="100%"
          height="100%"
          margin={{
            top: axisLabelSpace,
            right: 0,
            bottom: axisLabelSpace,
            left: 0,
          }}
          accessibilityLayer={false}
          tabIndex={-1}
          barCategoryGap="24%"
        >
          {showYAxis && <PlotBoundsObserver overlayRef={itemOverlayRef} />}
          <ChartXAxis hide dataKey="id" scale="band" />
          {showYAxis ? (
            <ChartYAxis domain={[0, 'auto']} />
          ) : (
            <ChartYAxis hide domain={[0, 1]} allowDataOverflow />
          )}
          {horizontalGrid && <ChartGrid />}
          <ChartBar
            dataKey={showYAxis ? 'value' : 'plotValue'}
            minPointSize={minimumBarSize}
            background={linked ? linkedBackground : false}
          >
            {items.map(item => (
              <Cell
                key={item.id}
                fill={chartBarFill}
                data-atbl-internal-bar-id={item.id}
              />
            ))}
          </ChartBar>
        </RechartsBarChart>
      </ChartValueFormat>
    ),
    [
      valueFormat,
      data,
      axisLabelSpace,
      showYAxis,
      horizontalGrid,
      linked,
      linkedBackground,
      items,
    ]
  );

  const samples = {
    at: (event: { target: EventTarget | null }) =>
      sampleAt(event.target, '.altertable-chart-column'),
    element: (index: number) =>
      sampleElement(plotRef.current, index)?.querySelector(
        '.altertable-chart-column'
      ) ?? null,
  };

  // Hover highlights one bar in place, so moving between bars renders no bars.
  useLayoutEffect(() => {
    const bar = barElement(plotRef.current, items, activeIndex);
    bar?.setAttribute('opacity', '0.75');
    return () => bar?.removeAttribute('opacity');
  }, [items, activeIndex, plot]);

  useLayoutEffect(() => {
    const scrollElement = scrollport.current;
    if (!scrollElement) return;
    // Hoisted callbacks below do not see narrowing, so keep the narrowed value.
    const element = scrollElement;
    function updateWidth() {
      // clientWidth rounds up fractional grid widths, which can create a
      // scrollbar and feed a different width back into this observer. The
      // plot fills the content box, inside the padding kept for focus rings.
      const style = getComputedStyle(element);
      const padding =
        parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      setViewportWidth(
        Math.floor(element.getBoundingClientRect().width - padding)
      );
    }
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(element);
    return () => observer.disconnect();
  }, [scrollport]);

  return (
    <figure
      className="altertable-selectable-bars"
      aria-label={ariaLabel}
      onPointerLeave={cursor.reset}
      onKeyDownCapture={cursor.reset}
      onPointerDownCapture={event => {
        if (event.pointerType !== 'mouse') cursor.reset();
      }}
    >
      {items.length === 0 && <span>No data</span>}
      <div
        className="altertable-selectable-bars-scroll"
        data-time-axis={compactTimeAxis || undefined}
        style={
          {
            '--atbl-internal-bar-axis-space': `${axisLabelSpace}px`,
          } as CSSProperties
        }
        ref={scrollport}
      >
        <div
          className="altertable-selectable-bars-plot"
          ref={plotRef}
          style={{ width: plotWidth }}
        >
          <div
            className="altertable-chart-canvas"
            aria-hidden="true"
            ref={canvasRef}
          >
            {plot}
          </div>
          <ChartTooltip
            variant="chart"
            className="altertable-chart-samples"
            followCursor={false}
            boundaryRefs={[canvasRef, scrollport]}
            samples={samples}
            anchorRect={index => {
              const bar = barElement(plotRef.current, items, index);
              const column = samples.element(index);
              const bounds = (bar ?? column)?.getBoundingClientRect();
              if (!bounds) return null;
              // Without a drawn bar, anchor at the baseline of the bar area.
              const top = bar
                ? bounds.top
                : (column
                    ?.querySelector('.altertable-selectable-bars-area')
                    ?.getBoundingClientRect().bottom ?? bounds.top);
              return new DOMRect(bounds.left + bounds.width / 2, top, 0, 0);
            }}
            onOpenChange={(open, index) =>
              setActiveIndex(open ? index : undefined)
            }
            content={index => {
              const item = items[index];
              return item ? (
                <>
                  <strong>{item.label}</strong>
                  <span>{`${formatValue(item.value)} ${unit}`}</span>
                </>
              ) : null;
            }}
          >
            <BarChartItems
              items={items}
              range={range}
              minWidth={compactTimeAxis ? 0 : 36}
              unit={unit}
              formatValue={formatValue}
              itemActions={itemActions}
              actions={chartActions.actions}
              cursor={cursor}
              ticks={ticks}
              axisLabels={axisLabels}
              overlayRef={itemOverlayRef}
            />
          </ChartTooltip>
        </div>
      </div>
      {chartActions.feedback}
    </figure>
  );
}
