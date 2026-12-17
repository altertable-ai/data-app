import {
  chartField,
  type HorizontalGridProps,
} from '@altertable/data-app-visualization/internal';
import type {
  ChartSeries,
  ChartXValue,
} from '@altertable/data-app-visualization/internal';
import {
  Chart,
  type ChartReference,
} from '@altertable/data-app-visualization/internal';
import {
  classNames,
  useAuthoringWarning,
} from '@altertable/data-app-visualization/internal';
import type { ChartCursorGroup } from '@altertable/data-app-visualization/internal';
import type { MetricFormat } from '@altertable/data-app/format';
import {
  Children,
  Fragment,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from 'react';

/** A field name, or a function that reads the value from a row. */
type DataKey<Row, Value = unknown> = string | number | ((row: Row) => Value);

type AxisTickFormatter<Value = unknown> = (
  value: Value,
  index: number
) => ReactNode;

/** Recharts props that earlier versions passed through, such as layout, styling,
 * and custom content: still accepted so apps compile, and ignored, since the chart
 * lays itself out. */
type RechartsProps = { [prop: string]: unknown };

type XAxisProps<Row, Value> = RechartsProps & {
  dataKey?: DataKey<Row, Value>;
  /** `number` reads numeric offsets; a `time` or `utc` scale reads epoch milliseconds instead. */
  type?: 'number' | 'category';
  /** `time` and `utc` read epoch milliseconds; other scales are ignored. */
  scale?: unknown;
  /** Labels each x value, as the rows supply it. */
  tickFormatter?: AxisTickFormatter<Value>;
  xAxisId?: string | number;
  unit?: string | number;
};

type YAxisProps = RechartsProps & {
  yAxisId?: string | number;
  /** `right` draws the axis at the end of the plot, for a second unit. */
  orientation?: 'left' | 'right';
  /** Labels values on this axis and in readings of the series it draws. */
  tickFormatter?: AxisTickFormatter<number>;
  /** Names the quantity in readings of the series this axis draws. */
  unit?: string | number;
  /** @deprecated Ignored: value axes fit their data with nice ticks. */
  domain?: unknown;
  /** @deprecated Ignored: value axes fit their labels. */
  width?: number;
  /** @deprecated Ignored. */
  ticks?: readonly unknown[];
  /** @deprecated Ignored. */
  type?: 'number' | 'category';
  /** @deprecated Ignored. */
  dataKey?: unknown;
};

type SeriesProps<Row, Value> = RechartsProps & {
  /** @deprecated Ignored: marks draw their own shapes. */
  shape?: RechartsRender;
  /** @deprecated Ignored. */
  activeBar?: RechartsRender;
  /** @deprecated Ignored. */
  dot?: RechartsRender;
  /** @deprecated Ignored. */
  activeDot?: RechartsRender;
  /** @deprecated Ignored: the tooltip reads every value. */
  label?: RechartsRender;
  dataKey: DataKey<Row, Value>;
  /** Legend and tooltip label; defaults to the data key. */
  name?: string | number;
  /** Stable ID; linked charts highlight series with the same ID. */
  id?: string;
  /** The x axis to draw against, when the chart declares several. */
  xAxisId?: string | number;
  yAxisId?: string | number;
  unit?: string | number;
  hide?: boolean;
};

type LineProps<Row, Value> = SeriesProps<Row, Value> & { stroke?: string };
type AreaProps<Row, Value> = SeriesProps<Row, Value> & {
  fill?: string;
  /** The series color when `fill` is not set. */
  stroke?: string;
  stackId?: string | number;
};
type BarProps<Row, Value> = AreaProps<Row, Value>;
type PartProps<Row> = BarProps<Row, unknown> & LineProps<Row, unknown>;

type ReferenceLineProps<X, Y> = RechartsProps & {
  /** The value the line marks; lines at an `x` are not drawn. */
  y?: Y;
  x?: X;
  /** Text, or an object with a `value`; other labels are not drawn. */
  label?: unknown;
  yAxisId?: string | number;
};

/** @deprecated Ignored: charts always show inspection tooltips. */
type ComposedTooltipProps = RechartsProps & {
  /** @deprecated Ignored: use `tooltip` on `Chart`. */
  content?: ReactNode | ((props: RechartsTooltipState) => ReactNode);
};

/** What Recharts passed to custom tooltip content: still typed so earlier
 * callbacks compile. */
type RechartsTooltipState = {
  active?: boolean;
  label?: unknown;
  payload: readonly RechartsEntry[];
};

/** A series as Recharts described it to legend and tooltip callbacks. */
type RechartsEntry = RechartsProps & {
  name?: string | number;
  value?: unknown;
  dataKey?: unknown;
  color?: string;
};

/** @deprecated Ignored: charts with several series always show a legend. */
export type ComposedChartLegendProps = RechartsProps & {
  maxVisibleItems?: number;
  interactive?: boolean;
  formatter?: (
    value: unknown,
    entry: RechartsEntry,
    index: number
  ) => ReactNode;
  itemSorter?: ((entry: RechartsEntry) => number | string) | string | null;
};

/** Props Recharts passed to custom shapes, dots, and labels; spread onto your own
 * Recharts elements. */
// oxlint-disable-next-line no-explicit-any -- Recharts typed these as any.
type RechartsShapeProps = any;

/** @deprecated Ignored: marks draw their own shapes. */
type RechartsRender =
  | ReactNode
  | object
  | ((props: RechartsShapeProps) => ReactNode);

/** Parts are read, not rendered: ComposedChart turns them into one `Chart`. */
function XAxis<Row = unknown, Value = unknown>(
  _props: XAxisProps<Row, Value>
): ReactNode {
  return null;
}
function YAxis<Row = unknown, Value = number>(
  _props: YAxisProps & { dataKey?: DataKey<Row, Value> }
): ReactNode {
  return null;
}
function Line<Row = unknown, Value = number | null>(
  _props: LineProps<Row, Value>
): ReactNode {
  return null;
}
function Area<Row = unknown, Value = number | null>(
  _props: AreaProps<Row, Value>
): ReactNode {
  return null;
}
function Bar<Row = unknown, Value = number | null>(
  _props: BarProps<Row, Value>
): ReactNode {
  return null;
}
function ReferenceLine<X = unknown, Y = unknown>(
  _props: ReferenceLineProps<X, Y>
): ReactNode {
  return null;
}
/** @deprecated Charts always show inspection tooltips. */
function Tooltip(_props: ComposedTooltipProps): ReactNode {
  return null;
}
/** @deprecated Charts with several series always show a legend. */
function Legend(_props: ComposedChartLegendProps): ReactNode {
  return null;
}
type CartesianGridProps = RechartsProps;

/** @deprecated Use `horizontalGrid` on ComposedChart. */
function CartesianGrid(_props: CartesianGridProps): ReactNode {
  return null;
}

/** Parts that Chart cannot draw: accepted so apps compile, and reported to the
 * app's diagnostics when used. */
/** @deprecated Not drawn: use `ScatterChart` for scatter plots. */
function Scatter<Row = unknown, Value = number>(
  _props: RechartsProps & {
    data?: readonly Row[];
    dataKey?: DataKey<Row, Value>;
  }
): ReactNode {
  return null;
}
/** @deprecated Not drawn. */
function ZAxis<Row = unknown, Value = unknown>(
  _props: RechartsProps & { dataKey?: DataKey<Row, Value> }
): ReactNode {
  return null;
}
/** @deprecated Not drawn: use `ReferenceLine`. */
function ReferenceArea<X = unknown, Y = unknown>(
  _props: RechartsProps & { x1?: X; x2?: X; y1?: Y; y2?: Y }
): ReactNode {
  return null;
}
/** @deprecated Not drawn: use `ReferenceLine`. */
function ReferenceDot<X = unknown, Y = unknown>(
  _props: RechartsProps & { x?: X; y?: Y }
): ReactNode {
  return null;
}
/** @deprecated Drag across the plot to zoom instead. */
function Brush(_props: RechartsProps): ReactNode {
  return null;
}
/** @deprecated Not drawn: series take one color. */
function Cell(_props: RechartsProps): ReactNode {
  return null;
}
/** @deprecated Not drawn: the tooltip reads every value. */
function Label(_props: RechartsProps): ReactNode {
  return null;
}
/** @deprecated Not drawn: the tooltip reads every value. */
function LabelList(_props: RechartsProps): ReactNode {
  return null;
}
/** @deprecated Not drawn. */
function ErrorBar(_props: RechartsProps): ReactNode {
  return null;
}
/** @deprecated Not drawn. */
function Dot(_props: RechartsProps): ReactNode {
  return null;
}

/** Parts the chart reads and draws. */
const drawnParts = new Set<unknown>([
  XAxis,
  YAxis,
  Line,
  Area,
  Bar,
  ReferenceLine,
  Tooltip,
  Legend,
  CartesianGrid,
  Brush,
]);

/** Undrawn parts by name, for the diagnostics. Brush is left out: dragging to
 * zoom does its work. */
const undrawnParts = new Map<unknown, string>([
  [Scatter, 'Scatter'],
  [ZAxis, 'ZAxis'],
  [ReferenceArea, 'ReferenceArea'],
  [ReferenceDot, 'ReferenceDot'],
  [Cell, 'Cell'],
  [Label, 'Label'],
  [LabelList, 'LabelList'],
  [ErrorBar, 'ErrorBar'],
  [Dot, 'Dot'],
]);

/** Props Recharts drew that change what readers see; the chart ignores them, so
 * setting one raises a warning. Cosmetic props, such as dots, stay silent. */
const ignoredProps = new Map<unknown, readonly string[]>([
  [YAxis, ['YAxis domain', 'YAxis ticks']],
  [Tooltip, ['Tooltip content', 'Tooltip formatter']],
  [Legend, ['Legend formatter']],
  [Line, ['Line label', 'Line shape']],
  [Area, ['Area label', 'Area shape']],
  [Bar, ['Bar label', 'Bar shape']],
]);

export type ComposedChartProps<Row = unknown> = HorizontalGridProps &
  RechartsProps & {
    /** Name the plot in its widget instead. */
    title?: never;
    /** @deprecated Bars run vertically; use `BarChart` for horizontal bars. */
    layout?: unknown;
    /** Displayed rows; parts select fields with `dataKey`. */
    data: readonly Row[];
    /** Describes the measures and scope for assistive technology. */
    ariaLabel: string;
    /** Formats values on the axes, tooltip, and callouts. Axis `tickFormatter`s override it for their series. */
    valueFormat?: MetricFormat;
    /** Moves with other charts given the same handle: hover, highlight, and zoom. */
    cursorGroup?: ChartCursorGroup;
    /** Plot height in pixels. By default it follows the chart's width, from 220px to 420px. */
    height?: number;
    className?: string;
    /** `XAxis`, `YAxis`, `Line`, `Area`, `Bar`, and `ReferenceLine` parts, in any order. */
    children?: ReactNode;
  };

/** Lines, areas, and bars declared as parts over shared rows, drawn by `Chart`.
 * @deprecated Use `<Chart>`, which takes series as data and adds comparison and callouts. */
export function ComposedChart<Row>({
  data,
  ariaLabel,
  valueFormat,
  cursorGroup,
  height,
  className,
  horizontalGrid,
  children,
  layout,
}: ComposedChartProps<Row>) {
  const vertical = layout === 'vertical';
  // Parts arrive as new elements on every render, so there is nothing to memoize;
  // Chart's own memos keep hover renders cheap.
  const spec = readParts<Row>(children, vertical);
  const warnings = [
    vertical &&
      'ComposedChart draws a vertical layout as columns. Use Chart, which draws bars as rows when their names do not fit, or RankedList.',
    spec.undrawn.length &&
      `ComposedChart does not draw ${spec.undrawn.join(', ')}. Use Chart, or ScatterChart for scatter plots.`,
    spec.ignored.length &&
      `ComposedChart ignores ${spec.ignored.join(', ')}, so it may read differently than it did. Use Chart.`,
    spec.skipped.length &&
      `ComposedChart skipped ${spec.skipped.join(', ')}: it reads only its own parts, so pass them as direct children, or use Chart.`,
  ].filter(Boolean);
  useAuthoringWarning(ariaLabel, warnings.join(' ') || undefined);
  // Formatters receive x values as the rows supplied them, as they always did.
  const xFormat = suppliedXFormat(spec, data);
  const [first, ...rest] = spec.series;
  return (
    <Chart
      ariaLabel={ariaLabel}
      rows={data}
      x={spec.x}
      xFormat={xFormat}
      categorical={spec.categorical}
      valueFormat={valueFormat}
      link={cursorGroup}
      references={spec.references}
      height={height}
      className={classNames('altertable-composed-chart', className)}
      horizontalGrid={horizontalGrid}
      series={
        first ? [first, ...rest] : [{ id: 'none', label: '', value: noValue }]
      }
    />
  );
}

/** Formats x values as the rows supplied them, as tick formatters always got. */
function suppliedXFormat<Row>(
  spec: ReturnType<typeof readParts<Row>>,
  data: readonly Row[]
) {
  const { tickFormatter, x, readX } = spec;
  if (!tickFormatter) return undefined;
  const supplied = new Map(data.map(row => [xKey(x(row)), readX(row)]));
  return (value: ChartXValue) =>
    nodeText(tickFormatter(supplied.get(xKey(value)) ?? value, 0));
}

ComposedChart.XAxis = XAxis;
ComposedChart.YAxis = YAxis;
ComposedChart.Line = Line;
ComposedChart.Area = Area;
ComposedChart.Bar = Bar;
ComposedChart.ReferenceLine = ReferenceLine;
ComposedChart.Tooltip = Tooltip;
ComposedChart.Legend = Legend;
ComposedChart.CartesianGrid = CartesianGrid;
ComposedChart.Scatter = Scatter;
ComposedChart.ZAxis = ZAxis;
ComposedChart.ReferenceArea = ReferenceArea;
ComposedChart.ReferenceDot = ReferenceDot;
ComposedChart.Brush = Brush;
ComposedChart.Cell = Cell;
ComposedChart.Label = Label;
ComposedChart.LabelList = LabelList;
ComposedChart.ErrorBar = ErrorBar;
ComposedChart.Dot = Dot;

function noValue() {
  return null;
}

/** Formatters may return any node; the chart draws text. */
function nodeText(node: ReactNode) {
  return typeof node === 'string' || typeof node === 'number'
    ? String(node)
    : '';
}

function labelText(label: unknown) {
  if (typeof label === 'string' || typeof label === 'number')
    return String(label);
  if (typeof label === 'object' && label !== null && 'value' in label)
    return labelText(label.value);
  return '';
}

function unitText(unit: string | number | undefined) {
  return unit === undefined ? undefined : String(unit);
}

function xKey(value: ChartXValue) {
  return value instanceof Date ? value.getTime() : value;
}

/** Every part element, with fragments and conditional parts flattened. */
function partElements(children: ReactNode): ReactElement<object>[] {
  return Children.toArray(children).flatMap(child => {
    if (!isValidElement<{ children?: ReactNode }>(child)) return [];
    return child.type === Fragment
      ? partElements(child.props.children)
      : [child];
  });
}

/** Reads a field, a dotted path such as `time.hour`, or an accessor's result. */
function readKey<Row>(row: Row, key: DataKey<Row> | undefined): unknown {
  if (key === undefined) return undefined;
  return typeof key === 'function' ? key(row) : chartField(row, key);
}

function keyName<Row>(key: DataKey<Row>, index: number) {
  return typeof key === 'function' ? `series-${index}` : String(key);
}

function toValue(value: unknown) {
  const number = typeof value === 'string' ? Number(value) : value;
  return typeof number === 'number' && Number.isFinite(number) ? number : null;
}

function formatTick<Value>(format: AxisTickFormatter<Value>) {
  return (value: Value) => nodeText(format(value, 0));
}

function readParts<Row>(children: ReactNode, vertical: boolean) {
  const elements = partElements(children);
  // A vertical layout runs categories down the Y axis: read it as columns.
  const parts = vertical ? elements.map(transpose) : elements;
  // Series may nest undrawn parts, such as a Bar's Cells or a Line's LabelList.
  const undrawn = new Set<string>();
  for (const part of [
    ...parts,
    ...parts.flatMap(part =>
      partElements((part.props as { children?: ReactNode }).children)
    ),
  ]) {
    const name = undrawnParts.get(part.type);
    if (name) undrawn.add(name);
  }
  const ignored = new Set<string>();
  for (const part of parts) {
    const props = part.props as Record<string, unknown>;
    for (const name of ignoredProps.get(part.type) ?? [])
      if (props[name.split(' ')[1] ?? ''] !== undefined) ignored.add(name);
  }
  // Parts are read, not rendered, so a part inside an app's own component is lost.
  const skipped = new Set<string>();
  for (const part of parts)
    if (!undrawnParts.has(part.type) && !drawnParts.has(part.type))
      skipped.add(elementName(part.type));
  // The x axis the series draw against: the one their `xAxisId` names.
  const seriesAxisId = (
    parts.find(part => [Line, Area, Bar].includes(part.type as typeof Bar))
      ?.props as PartProps<Row> | undefined
  )?.xAxisId;
  const xAxes = parts
    .filter(part => part.type === XAxis)
    .map(part => part.props as XAxisProps<Row, unknown>);
  const xAxis =
    xAxes.find(axis => (axis.xAxisId ?? 0) === (seriesAxisId ?? 0)) ?? xAxes[0];
  const yAxes = parts
    .filter(part => part.type === YAxis)
    .map(part => part.props as YAxisProps);
  const endAxis = yAxes.find(axis => axis.orientation === 'right');
  function yAxisOf(id: string | number | undefined) {
    return yAxes.find(axis => (axis.yAxisId ?? 0) === (id ?? 0));
  }

  const timeScale = xAxis?.scale === 'time' || xAxis?.scale === 'utc';
  const offsets = xAxis?.type === 'number' && !timeScale;
  function x(row: Row): ChartXValue {
    const value = readKey(row, xAxis?.dataKey);
    if (value instanceof Date) return value;
    // Time axes read epoch milliseconds; ISO strings draw a time axis by themselves.
    if (timeScale && typeof value === 'number') return new Date(value);
    if (offsets) return Number(value);
    return typeof value === 'string' || typeof value === 'number'
      ? String(value)
      : '';
  }
  const series: ChartSeries<Row>[] = [];
  const references: ChartReference[] = [];
  const ids = new Set<string>();
  parts.forEach((part, index) => {
    if (part.type === ReferenceLine) {
      const props = part.props as ReferenceLineProps<unknown, unknown>;
      const value = toValue(props.y);
      if (value === null) {
        undrawn.add('ReferenceLine without a y value');
        return;
      }
      const axis = yAxisOf(props.yAxisId);
      references.push({
        value,
        label: labelText(props.label),
        axis: axis && axis === endAxis ? 'end' : 'start',
      });
      return;
    }
    const mark =
      part.type === Line
        ? 'line'
        : part.type === Area
          ? 'area'
          : part.type === Bar
            ? 'bar'
            : null;
    if (!mark) return;
    const props = part.props as PartProps<Row>;
    if (props.hide) return;
    let id = props.id ?? keyName(props.dataKey, index);
    while (ids.has(id)) id = `${id}-${index}`;
    ids.add(id);
    const axis = yAxisOf(props.yAxisId);
    const format = axis?.tickFormatter;
    const base = {
      id,
      label: String(props.name ?? keyName(props.dataKey, index)),
      unit: unitText(props.unit ?? axis?.unit),
      axis: axis && axis === endAxis ? ('end' as const) : ('start' as const),
      valueFormat: format ? formatTick(format) : undefined,
      value: (row: Row) => toValue(readKey(row, props.dataKey)),
    };
    if (mark === 'line') series.push({ ...base, mark, color: props.stroke });
    else if (props.stackId != null)
      series.push({
        ...base,
        mark,
        color: props.fill ?? props.stroke,
        stack: String(props.stackId),
      });
    else series.push({ ...base, mark, color: props.fill ?? props.stroke });
  });
  return {
    x,
    categorical: xAxis?.type === 'category',
    readX: (row: Row) => readKey(row, xAxis?.dataKey),
    tickFormatter: xAxis?.tickFormatter,
    series,
    references,
    undrawn: [...undrawn],
    ignored: [...ignored],
    skipped: [...skipped],
  };
}

/** Swaps a part's axes, so a vertical layout reads as columns: the Y axis gives the
 * categories, the X axis the values, and a line at an `x` marks a value. */
function transpose(part: ReactElement<object>): ReactElement<object> {
  const type =
    part.type === XAxis ? YAxis : part.type === YAxis ? XAxis : part.type;
  const props = { ...(part.props as RechartsProps) };
  for (const [a, b] of [
    ['x', 'y'],
    ['xAxisId', 'yAxisId'],
  ] as const)
    [props[a], props[b]] = [props[b], props[a]];
  // Axis types and the category key follow the swap; `right` has no meaning now.
  if (type === YAxis) delete props.orientation;
  return { ...part, type, props };
}

/** How a skipped child reads in diagnostics, such as `<MyLine>`. */
function elementName(type: unknown) {
  if (typeof type === 'string') return `<${type}>`;
  if (typeof type === 'function')
    return `<${(type as { displayName?: string }).displayName ?? (type.name || 'Component')}>`;
  return 'an element';
}
