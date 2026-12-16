import { useDateAxisLabel, useDateAxisBar } from './chart-date-axis.tsx';
export { ChartXAxis } from './chart-date-axis.tsx';
import { formatMetric, formatNumber } from '@altertable/data-app/format';
import {
  cloneElement,
  isValidElement,
  useCallback,
  use,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
  type ComponentRef,
} from 'react';
import {
  Area,
  Dot,
  type DotProps,
  Bar,
  Brush,
  Rectangle,
  Line,
  Scatter,
  YAxis,
  useYAxisTicks,
  useCartesianChartLayout,
  usePlotArea,
  CartesianGrid,
  ReferenceLine,
  Tooltip,
  DefaultTooltipContent,
  type TooltipContentProps,
  type BarProps,
  type BarShapeProps,
  type LineProps,
  type AreaProps,
} from 'recharts';

import { chartField } from './chart-data.ts';
import {
  ChartActiveSampleContext,
  ChartInteractionContext,
  ChartRegistrationContext,
  type ChartDataKey,
  ChartSeries,
  useChartSeries,
  isChartSeriesActive,
} from './chart-interaction.tsx';
import {
  ChartLegendInteractionContext,
  chartLegendSeriesKey,
  useChartLegendSeries,
} from './chart-legend-interaction.tsx';
import { ChartValueFormat, axisValueFormatter } from './chart-value-format.ts';
import {
  chartBarFill,
  chartPaletteColor,
  otherChartColor,
} from './chartColor.ts';
import { ChartLegend } from './ChartLegend.tsx';
import { TooltipSurface } from './TooltipSurface.tsx';

const firstSeriesColor = chartPaletteColor(0);

function isOtherSeries<Row, Value>({
  id,
  dataKey,
}: Partial<Pick<LineProps<Row, Value>, 'id' | 'dataKey'>>) {
  return id === 'other' || dataKey === 'other';
}

/** Hollow sample marker shared by standalone and composed series. */
export function ChartDot({
  active = false,
  stroke = firstSeriesColor,
  fill = active ? stroke : 'var(--atbl-surface)',
  r = active ? 4.5 : 3,
  ...props
}: DotProps & { active?: boolean }) {
  return <Dot stroke={stroke} fill={fill} r={r} strokeWidth={2} {...props} />;
}

function NearestChartDot({
  seriesId,
  cx,
  cy,
  stroke,
}: DotProps & { seriesId: string }) {
  const interaction = use(ChartInteractionContext);
  const registerPoint = use(ChartRegistrationContext)?.registerPoint;
  const legend = useChartLegendSeries(seriesId, undefined);
  useLayoutEffect(() => {
    if (legend.hidden || cx == null || cy == null) return;
    return registerPoint?.(seriesId, cx, cy);
  }, [registerPoint, seriesId, cx, cy, legend.hidden]);
  const active = !legend.hidden && isChartSeriesActive(interaction, seriesId);
  return active ? (
    <ChartDot
      cx={cx}
      cy={cy}
      stroke={stroke}
      active
      style={{ pointerEvents: 'none' }}
    />
  ) : null;
}

type InspectedBarProps = BarShapeProps & {
  seriesId: string;
  shape: BarProps<unknown, number | null>['shape'];
  activeShape: BarProps<unknown, number | null>['activeBar'];
  dimmed: boolean;
};

/** Recharts does not export its bar-shape dispatcher; keep this adapter isolated. */
function renderBarShape(
  option: InspectedBarProps['shape'],
  props: BarShapeProps
) {
  if (isValidElement(option))
    return cloneElement(option as ReactElement<BarShapeProps>, {
      ...props,
      ...option.props,
    });
  if (option === Rectangle) return <Rectangle {...props} />;
  if (typeof option === 'function') return option(props, props.index);
  if (option && typeof option === 'object')
    return <Rectangle {...props} {...option} />;
  return <Rectangle {...props} />;
}

function InspectedBarVisual(inspected: InspectedBarProps) {
  const interaction = use(ChartInteractionContext);
  const activeBar = use(ChartActiveSampleContext)?.activeBar;
  const selected = Boolean(
    interaction?.isPointerInspection &&
    activeBar &&
    (interaction.sampleInspection ||
      activeBar.seriesId === inspected.seriesId) &&
    activeBar.index === inspected.originalDataIndex
  );
  // Every bar reads the active sample; only the two whose selection changes redraw.
  return useMemo(() => {
    const { seriesId: _, shape, activeShape, dimmed, ...props } = inspected;
    const renderedProps = {
      ...props,
      isActive: selected || Boolean(props.isActive),
      opacity: dimmed ? undefined : selected ? 0.75 : props.opacity,
    };
    const option =
      selected && activeShape && activeShape !== true ? activeShape : shape;
    const rendered = renderBarShape(option, renderedProps);
    return dimmed ? <g opacity={0.2}>{rendered}</g> : rendered;
  }, [inspected, selected]);
}

/** Shared series defaults; native props override every authored choice. */
function InspectedBarShape({
  seriesId,
  shape,
  activeShape,
  dimmed,
  ...props
}: InspectedBarProps) {
  const registerBar = use(ChartRegistrationContext)?.registerBar;
  const { x, y, width, height, originalDataIndex, value, payload } = props;
  const reading = Array.isArray(value) ? value[1] - value[0] : value;
  useLayoutEffect(() => {
    if (reading === 0 || width <= 0 || height <= 0) return;
    return registerBar?.({
      seriesId,
      index: originalDataIndex,
      x,
      y,
      width,
      height,
      payload,
    });
  }, [
    registerBar,
    seriesId,
    originalDataIndex,
    x,
    y,
    width,
    height,
    reading,
    payload,
  ]);
  return (
    <InspectedBarVisual
      {...props}
      seriesId={seriesId}
      shape={shape}
      activeShape={activeShape}
      dimmed={dimmed}
    />
  );
}

export function ChartBar<Row = unknown, Value = number | null>(
  props: BarProps<Row, Value>
) {
  useDateAxisBar(props.xAxisId);
  const series = useChartSeries(props.id);
  const legend = useChartLegendSeries(series.id, props.dataKey);
  const interaction = use(ChartLegendInteractionContext);
  const layout = useCartesianChartLayout();
  const plotHeight = usePlotArea()?.height ?? 0;
  // Columns widen as the plot grows taller, from 30px on a 220px plot.
  const maxBarSize =
    layout === 'vertical' ? 30 : Math.max(30, Math.round(plotHeight * 0.135));
  const registerBarAxis = interaction?.registerBarAxis;
  const key = chartLegendSeriesKey(series.id, props.dataKey);
  const axisId =
    layout === 'vertical' ? (props.xAxisId ?? 0) : (props.yAxisId ?? 0);
  const inspectStack = props.stackId != null;
  const inspectedShape = useCallback(
    (shapeProps: BarShapeProps) => (
      <InspectedBarShape
        {...shapeProps}
        seriesId={series.id}
        shape={props.shape}
        activeShape={props.activeBar}
        dimmed={legend.dimmed}
      />
    ),
    [series.id, props.shape, props.activeBar, legend.dimmed]
  );
  useLayoutEffect(
    () => (key && !props.hide ? registerBarAxis?.(key, axisId) : undefined),
    [registerBarAxis, key, axisId, props.hide]
  );
  return (
    <ChartSeries id={series.id}>
      <Bar<Row, Value>
        fill={isOtherSeries(props) ? otherChartColor : chartBarFill}
        radius={props.stackId == null ? [5, 5, 0, 0] : 0}
        maxBarSize={maxBarSize}
        isAnimationActive={false}
        {...props}
        activeBar={
          inspectStack
            ? false
            : (props.activeBar ?? (series.active ? { opacity: 0.75 } : false))
        }
        shape={inspectStack ? inspectedShape : props.shape}
        id={series.id}
        hide={legend.hidden || props.hide}
        opacity={legend.hidden ? 0 : legend.dimmed ? 0.2 : props.opacity}
        style={{
          ...props.style,
          pointerEvents: legend.hidden ? 'none' : props.style?.pointerEvents,
        }}
      />
    </ChartSeries>
  );
}

/** Sample dots are opt-in with dot=true.
 * activeDot independently controls the hovered point. Native dot props and renderers remain available. */
export function ChartLine<Row = unknown, Value = number | null>({
  stroke: explicitStroke,
  dot = false,
  activeDot,
  ...props
}: LineProps<Row, Value>) {
  const stroke =
    explicitStroke ??
    (isOtherSeries(props) ? otherChartColor : firstSeriesColor);
  const series = useChartSeries(props.id);
  const legend = useChartLegendSeries(series.id, props.dataKey);
  return (
    <ChartSeries id={series.id}>
      <Line<Row, Value>
        type="linear"
        stroke={stroke}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        dot={
          legend.hidden
            ? false
            : dot === true
              ? ({ cx, cy }) => <ChartDot cx={cx} cy={cy} stroke={stroke} />
              : dot
        }
        activeDot={
          legend.hidden || legend.inspectingLegend
            ? false
            : activeDot === undefined || activeDot === true
              ? ({ cx, cy }) => (
                  <NearestChartDot
                    seriesId={series.id}
                    cx={cx}
                    cy={cy}
                    stroke={stroke}
                  />
                )
              : activeDot
        }
        isAnimationActive={false}
        {...props}
        id={series.id}
        hide={legend.hidden || props.hide}
        opacity={legend.hidden ? 0 : legend.dimmed ? 0.2 : props.opacity}
        style={{
          ...props.style,
          pointerEvents: legend.hidden ? 'none' : props.style?.pointerEvents,
        }}
      />
    </ChartSeries>
  );
}

/** Filled series with the same sample-dot and activeDot options as ChartLine. */
export function ChartArea<Row = unknown, Value = number | null>({
  stroke: explicitStroke,
  dot = false,
  activeDot,
  ...props
}: AreaProps<Row, Value>) {
  const stroke =
    explicitStroke ??
    (isOtherSeries(props) ? otherChartColor : firstSeriesColor);
  const series = useChartSeries(props.id);
  const legend = useChartLegendSeries(series.id, props.dataKey);
  return (
    <ChartSeries id={series.id}>
      <Area<Row, Value>
        legendType="square"
        type="linear"
        stroke={stroke}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill={stroke}
        fillOpacity={0.14}
        dot={
          legend.hidden
            ? false
            : dot === true
              ? ({ cx, cy }) => <ChartDot cx={cx} cy={cy} stroke={stroke} />
              : dot
        }
        activeDot={
          legend.hidden || legend.inspectingLegend
            ? false
            : activeDot === undefined || activeDot === true
              ? ({ cx, cy }) => (
                  <NearestChartDot
                    seriesId={series.id}
                    cx={cx}
                    cy={cy}
                    stroke={stroke}
                  />
                )
              : activeDot
        }
        isAnimationActive={false}
        {...props}
        id={series.id}
        hide={legend.hidden || props.hide}
        opacity={legend.hidden ? 0 : legend.dimmed ? 0.2 : props.opacity}
        style={{
          ...props.style,
          pointerEvents: legend.hidden ? 'none' : props.style?.pointerEvents,
        }}
      />
    </ChartSeries>
  );
}

export function ChartScatter<Row = unknown, Value = number>(
  props: ComponentProps<typeof Scatter<Row, Value>>
) {
  const series = useChartSeries(props.id);
  const legend = useChartLegendSeries(series.id, props.dataKey);
  return (
    <ChartSeries id={series.id}>
      <Scatter<Row, Value>
        fill={isOtherSeries(props) ? otherChartColor : firstSeriesColor}
        isAnimationActive={false}
        {...props}
        id={series.id}
        hide={legend.hidden || props.hide}
        opacity={legend.hidden ? 0 : legend.dimmed ? 0.2 : props.opacity}
        style={{
          ...props.style,
          pointerEvents: legend.hidden ? 'none' : props.style?.pointerEvents,
        }}
      />
    </ChartSeries>
  );
}

export function ChartYAxis<Row = unknown, Value = number>(
  props: ComponentProps<typeof YAxis<Row, Value>>
) {
  const registerCategoryAxis = use(
    ChartRegistrationContext
  )?.registerCategoryAxis;
  const id = props.yAxisId ?? 0;
  useLayoutEffect(() => {
    if (props.dataKey == null) return;
    return registerCategoryAxis?.('y', id, props.dataKey as ChartDataKey);
  }, [registerCategoryAxis, id, props.dataKey]);
  const format = use(ChartValueFormat);
  const ticks = useYAxisTicks(props.yAxisId);
  const formatter = axisValueFormatter(
    (ticks ?? [])
      .map(tick => tick.value)
      .filter((value): value is number => typeof value === 'number'),
    format
  );
  return (
    <YAxis<Row, Value>
      width="auto"
      stroke="var(--atbl-muted)"
      tickFormatter={formatter}
      tickLine={false}
      axisLine={false}
      tick={{ fontSize: 'var(--atbl-type-meta-size)' }}
      {...props}
    />
  );
}

function noGridLines(): number[] {
  return [];
}

export function ChartGrid(props: ComponentProps<typeof CartesianGrid>) {
  const vertical = useCartesianChartLayout() === 'vertical';
  const showZero = vertical
    ? props.vertical === true
    : props.horizontal === undefined || props.horizontal === true;
  return (
    <>
      <CartesianGrid
        stroke="var(--atbl-border)"
        vertical={false}
        // Recharts measures every category label to place lines it does not draw.
        {...(!props.vertical && { verticalCoordinatesGenerator: noGridLines })}
        {...(props.horizontal === false && {
          horizontalCoordinatesGenerator: noGridLines,
        })}
        {...props}
      />
      {showZero && (
        <ReferenceLine
          {...(vertical ? { x: 0 } : { y: 0 })}
          xAxisId={props.xAxisId}
          yAxisId={props.yAxisId}
          ifOverflow="discard"
          stroke={props.stroke ?? 'var(--atbl-muted)'}
          strokeOpacity={props.strokeOpacity ?? 0.55}
          strokeWidth={props.strokeWidth ?? 1.5}
        />
      )}
    </>
  );
}

type ChartBrushTravellerProps = {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
};

function ChartBrushTraveller({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
}: ChartBrushTravellerProps) {
  const centerX = x + width / 2;
  const grip = Math.min(4, height / 4);
  return (
    <g>
      <rect
        x={x + 0.5}
        y={y + 0.5}
        width={Math.max(0, width - 1)}
        height={Math.max(0, height - 1)}
        rx={Math.min(3, width / 2)}
        fill="var(--atbl-surface)"
        stroke="var(--atbl-muted)"
        strokeOpacity={0.6}
      />
      <line
        x1={centerX}
        x2={centerX}
        y1={y + height / 2 - grip}
        y2={y + height / 2 + grip}
        stroke="var(--atbl-muted)"
        strokeLinecap="round"
      />
    </g>
  );
}

/** Range selector themed with the chart tokens; native Brush props override. */
export function ChartBrush(props: ComponentProps<typeof Brush>) {
  return (
    <Brush
      height={24}
      travellerWidth={8}
      fill="var(--atbl-surface)"
      stroke="var(--atbl-chart-1)"
      traveller={<ChartBrushTraveller />}
      {...props}
    />
  );
}

/** Long readings keep the largest values and summarize the rest. */
const tooltipRowLimit = 10;

function tooltipReading(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : -Infinity;
}

export function ChartTooltipContent(
  props: ComponentProps<typeof DefaultTooltipContent> & { active?: boolean }
) {
  const valueFormat = use(ChartValueFormat);
  function formatValue(value: number) {
    return valueFormat ? formatMetric(value, valueFormat) : formatNumber(value);
  }
  if (!props.active || !props.payload?.length) return null;
  const rows =
    props.payload.length > tooltipRowLimit
      ? props.payload
          .slice()
          .sort((a, b) => {
            const difference =
              tooltipReading(b.value) - tooltipReading(a.value);
            return Number.isNaN(difference) ? 0 : difference;
          })
          .slice(0, tooltipRowLimit - 1)
      : props.payload;
  const hiddenRows = props.payload.length - rows.length;
  return (
    <TooltipSurface data-variant="chart" role="tooltip">
      <DefaultTooltipContent
        {...props}
        separator=""
        payload={rows.map(entry => ({
          ...entry,
          unit: undefined,
          formatter: (value, name, _item, index, payload) => {
            const formatter = entry.formatter ?? props.formatter;
            const formatted = formatter
              ? formatter(value, name, entry, index, props.payload ?? payload)
              : Array.isArray(value)
                ? value
                    .map(item =>
                      typeof item === 'number' ? formatValue(item) : item
                    )
                    .join(' ~ ')
                : typeof value === 'number'
                  ? formatValue(value)
                  : value;
            if (formatted == null) return null;
            const [displayValue, displayName] = Array.isArray(formatted)
              ? formatted
              : [formatted, name];
            return [
              <span
                key={entry.graphicalItemId}
                className="altertable-chart-tooltip-row"
              >
                <ChartLegend.Marker
                  kind="square"
                  className="altertable-chart-tooltip-marker"
                  color={
                    entry.color ??
                    entry.stroke ??
                    entry.fill ??
                    'var(--atbl-chart-1)'
                  }
                />
                <span className="altertable-chart-tooltip-reading">
                  {displayName}
                  {displayName !== undefined && displayName !== ''
                    ? (props.separator ?? ' : ')
                    : ''}
                  {displayValue}
                  {entry.unit}
                </span>
              </span>,
              '',
            ];
          },
        }))}
        contentStyle={{
          margin: 0,
          padding: 0,
          background: 'transparent',
          border: 0,
          whiteSpace: 'normal',
          ...props.contentStyle,
        }}
        labelStyle={{
          color: 'var(--atbl-text)',
          fontSize: 'var(--atbl-type-body-size)',
          fontWeight: 650,
          lineHeight: 1.2,
          ...props.labelStyle,
        }}
        itemStyle={{
          color: 'var(--atbl-text)',
          paddingTop: 2,
          paddingBottom: 0,
          ...props.itemStyle,
        }}
      />
      {hiddenRows > 0 && (
        <span className="altertable-chart-tooltip-more">
          +{hiddenRows} more
        </span>
      )}
    </TooltipSurface>
  );
}

const supportsTopLayer =
  typeof HTMLElement !== 'undefined' && 'showPopover' in HTMLElement.prototype;
const tooltipViewportGutter = 8;

type MeasuredTooltipContentProps = {
  children: ReactNode;
  onMeasure: (width: number, height: number) => void;
};

/** Recharts places tooltips inside the chart, where cards and scroll areas clip
 * them. A same-size placeholder keeps Recharts' placement, while the visible
 * tooltip is drawn in the top layer at that spot, kept inside the viewport. */
function MeasuredTooltipContent({
  children,
  onMeasure,
}: MeasuredTooltipContentProps) {
  const anchor = useRef<ComponentRef<'span'>>(null);
  const layer = useRef<ComponentRef<'span'>>(null);
  const [size, setSize] = useState<{ width: number; height: number }>();
  // Every render can carry a new Recharts translate, so follow the placeholder.
  useLayoutEffect(() => {
    const placeholder = anchor.current;
    const element = layer.current;
    if (!supportsTopLayer || !placeholder || !element) return;
    if (!element.matches(':popover-open')) element.showPopover();
    const rect = placeholder.getBoundingClientRect();
    const { clientWidth, clientHeight } = document.documentElement;
    const left = Math.min(
      rect.left,
      clientWidth - element.offsetWidth - tooltipViewportGutter
    );
    const top = Math.min(
      rect.top,
      clientHeight - element.offsetHeight - tooltipViewportGutter
    );
    element.style.left = `${Math.max(tooltipViewportGutter, left)}px`;
    element.style.top = `${Math.max(tooltipViewportGutter, top)}px`;
  });
  useLayoutEffect(() => {
    const element = layer.current;
    if (!element) return;
    const target = element;
    function measure() {
      const width = target.offsetWidth;
      const height = target.offsetHeight;
      setSize(current =>
        current?.width === width && current.height === height
          ? current
          : { width, height }
      );
      onMeasure(width, height);
    }
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [onMeasure]);
  if (!supportsTopLayer)
    return (
      <span ref={layer} style={{ display: 'block' }}>
        {children}
      </span>
    );
  return (
    <span
      ref={anchor}
      style={{ display: 'block', width: size?.width, height: size?.height }}
    >
      <span
        ref={layer}
        popover="manual"
        className="altertable-chart-tooltip-layer"
      >
        {children}
      </span>
    </span>
  );
}

function barTooltipPosition(
  bar: { x: number; y: number; width: number; height: number },
  plot: { x: number; y: number; width: number; height: number },
  size: { width: number; height: number }
) {
  const gap = 10;
  const right = bar.x + bar.width + gap;
  const left = bar.x - size.width - gap;
  const plotRight = plot.x + plot.width;
  const x =
    right + size.width <= plotRight
      ? right
      : left >= plot.x
        ? left
        : Math.max(plot.x, Math.min(right, plotRight - size.width));
  const edgeInset = Math.min(8, Math.max(0, (plot.height - size.height) / 2));
  const y = Math.max(
    plot.y + edgeInset,
    Math.min(
      bar.y + bar.height / 2 - size.height / 2,
      plot.y + plot.height - size.height - edgeInset
    )
  );
  return { x, y };
}

/** Uses the same surface as single-series inspection; Recharts owns interaction. */
const sampleCursor = {
  stroke: 'var(--atbl-muted)',
  strokeOpacity: 0.4,
  strokeWidth: 1,
};

/** Time axes read every series at the hovered time; other axes read the nearest series.
 * `shared` overrides the choice. */
export function ChartTooltip(props: ComponentProps<typeof Tooltip>) {
  const dateLabel = useDateAxisLabel(props.axisId);
  const interaction = use(ChartInteractionContext);
  const registerSampleInspection = use(
    ChartRegistrationContext
  )?.registerSampleInspection;
  const sampleInspection = props.shared ?? dateLabel != null;
  useLayoutEffect(
    () => (sampleInspection ? registerSampleInspection?.() : undefined),
    [sampleInspection, registerSampleInspection]
  );
  const sample = use(ChartActiveSampleContext);
  const legendInteraction = use(ChartLegendInteractionContext);
  const plot = usePlotArea();
  const [tooltipSize, setTooltipSize] = useState({ width: 0, height: 0 });
  const measureTooltip = useCallback((width: number, height: number) => {
    setTooltipSize(current =>
      current.width === width && current.height === height
        ? current
        : { width, height }
    );
  }, []);
  const { content: authoredContent, ...tooltipProps } = props;
  // Sample inspection follows the pointer and reads Recharts' hovered sample.
  const activeBar =
    interaction?.isPointerInspection && !sampleInspection
      ? (sample?.activeBar ?? null)
      : null;
  const position =
    activeBar && plot && tooltipSize.width && tooltipSize.height
      ? barTooltipPosition(activeBar, plot, tooltipSize)
      : interaction?.isPointerInspection &&
          !sampleInspection &&
          sample?.activePoint
        ? { y: sample.activePoint.y }
        : undefined;
  return (
    <Tooltip
      labelFormatter={dateLabel}
      position={position}
      cursor={
        sampleInspection && !legendInteraction?.suppressPlotInspection
          ? sampleCursor
          : false
      }
      isAnimationActive={false}
      {...tooltipProps}
      filterNull={activeBar ? false : props.filterNull}
      content={content => {
        if (legendInteraction?.suppressPlotInspection) return null;
        const selectedRow = activeBar?.payload;
        const payload = (
          interaction?.isPointerInspection &&
          interaction.seriesCount !== 1 &&
          !sampleInspection
            ? content.payload.filter(
                entry => entry.graphicalItemId === interaction.activeSeriesId
              )
            : content.payload
        ).filter(entry => {
          if (!legendInteraction?.focusedKeys) return true;
          const key = chartLegendSeriesKey(
            entry.graphicalItemId,
            entry.dataKey
          );
          return key == null || legendInteraction.focusedKeys.has(key);
        });
        const selectedPayload =
          selectedRow == null
            ? payload
            : payload.map(entry => {
                const key = entry.dataKey;
                const value =
                  typeof key === 'function'
                    ? key(selectedRow)
                    : key == null
                      ? entry.value
                      : chartField(selectedRow, key);
                return {
                  ...entry,
                  payload: selectedRow,
                  value: value as typeof entry.value,
                };
              });
        const categoryKey = interaction?.getCategoryDataKey(props.axisId ?? 0);
        const label =
          selectedRow == null || categoryKey == null
            ? content.label
            : typeof categoryKey === 'function'
              ? categoryKey(selectedRow)
              : chartField(selectedRow, categoryKey);
        const filtered: TooltipContentProps = {
          ...content,
          payload: selectedPayload,
          label: label as string | number | undefined,
        };
        const rendered =
          typeof authoredContent === 'function' ? (
            authoredContent(filtered)
          ) : isValidElement<TooltipContentProps>(authoredContent) ? (
            cloneElement(authoredContent, filtered)
          ) : (
            <ChartTooltipContent {...filtered} />
          );
        return (
          <MeasuredTooltipContent onMeasure={measureTooltip}>
            {rendered}
          </MeasuredTooltipContent>
        );
      }}
    />
  );
}
