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
import { classNames } from '@altertable/data-app-visualization/internal';
import type { ChartCursorGroup } from '@altertable/data-app-visualization/internal';
import type { MetricFormat } from '@altertable/data-app/format';
import {
  Children,
  Fragment,
  isValidElement,
  useMemo,
  type ReactElement,
  type ReactNode,
} from 'react';

/** A field name, or a function that reads the value from a row. */
type DataKey<Row, Value = unknown> = string | number | ((row: Row) => Value);

type AxisTickFormatter<Value = unknown> = (
  value: Value,
  index: number
) => ReactNode;

/** Recharts layout and styling props that earlier versions passed through:
 * still accepted so apps compile, and ignored, since the chart lays itself out. */
type IgnoredProps<Name extends string> = { [Key in Name]?: unknown };

type XAxisProps<Row, Value> = IgnoredProps<
  'domain' | 'interval' | 'height' | 'minTickGap' | 'ticks' | 'padding' | 'hide'
> & {
  dataKey?: DataKey<Row, Value>;
  /** `number` reads numeric offsets; a `time` or `utc` scale reads epoch milliseconds instead. */
  type?: 'number' | 'category';
  scale?: 'time' | 'utc' | 'auto' | 'linear';
  /** Labels each x value, as the rows supply it. */
  tickFormatter?: AxisTickFormatter<Value>;
  xAxisId?: string | number;
  unit?: string;
};

type YAxisProps = IgnoredProps<'allowDecimals' | 'tickCount' | 'hide'> & {
  yAxisId?: string | number;
  /** `right` draws the axis at the end of the plot, for a second unit. */
  orientation?: 'left' | 'right';
  /** Labels values on this axis and in readings of the series it draws. */
  tickFormatter?: AxisTickFormatter<number>;
  /** Names the quantity in readings of the series this axis draws. */
  unit?: string;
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

type SeriesProps<Row, Value> = IgnoredProps<
  | 'type'
  | 'dot'
  | 'activeDot'
  | 'strokeWidth'
  | 'strokeDasharray'
  | 'fillOpacity'
  | 'opacity'
  | 'radius'
  | 'maxBarSize'
  | 'connectNulls'
  | 'isAnimationActive'
> & {
  dataKey: DataKey<Row, Value>;
  /** Legend and tooltip label; defaults to the data key. */
  name?: string;
  /** Stable ID; linked charts highlight series with the same ID. */
  id?: string;
  /** The x axis to draw against, when the chart declares several. */
  xAxisId?: string | number;
  yAxisId?: string | number;
  unit?: string;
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

type ReferenceLineProps = IgnoredProps<'stroke' | 'strokeDasharray'> & {
  y: number;
  label?: string | { value?: string };
  yAxisId?: string | number;
};

/** @deprecated Ignored: charts always show inspection tooltips. */
type ComposedTooltipProps = IgnoredProps<'axisId' | 'formatter' | 'cursor'>;

/** Parts are read, not rendered: ComposedChart turns them into one `Chart`. */
function XAxis<Row = unknown, Value = unknown>(
  _props: XAxisProps<Row, Value>
): ReactNode {
  return null;
}
function YAxis(_props: YAxisProps): ReactNode {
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
function ReferenceLine(_props: ReferenceLineProps): ReactNode {
  return null;
}
/** @deprecated Charts always show inspection tooltips. */
function Tooltip(_props: ComposedTooltipProps): ReactNode {
  return null;
}
/** @deprecated Charts with several series always show a legend. */
function Legend(
  _props: IgnoredProps<'maxVisibleItems' | 'interactive'>
): ReactNode {
  return null;
}
type CartesianGridProps = { strokeDasharray?: string };

/** @deprecated Use `horizontalGrid` on ComposedChart. */
function CartesianGrid(_props: CartesianGridProps): ReactNode {
  return null;
}

export type ComposedChartProps<Row = unknown> = HorizontalGridProps &
  IgnoredProps<'margin' | 'barGap' | 'barCategoryGap' | 'syncId'> & {
    /** Displayed rows; parts select fields with `dataKey`. */
    data: readonly Row[];
    /** Describes the measures and scope for assistive technology. */
    ariaLabel: string;
    /** Formats values on the axes, tooltip, and callouts. Axis `tickFormatter`s override it for their series. */
    valueFormat?: MetricFormat;
    /** Moves with other charts given the same handle: hover, highlight, and zoom. */
    cursorGroup?: ChartCursorGroup;
    /** Plot height in pixels. Defaults to 240. */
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
}: ComposedChartProps<Row>) {
  const spec = useMemo(() => readParts<Row>(children), [children]);
  // Formatters receive x values as the rows supplied them, as they always did.
  const xFormat = useMemo(() => {
    const { tickFormatter, x, readX } = spec;
    if (!tickFormatter) return undefined;
    const supplied = new Map(data.map(row => [xKey(x(row)), readX(row)]));
    return (value: ChartXValue) =>
      nodeText(tickFormatter(supplied.get(xKey(value)) ?? value, 0));
  }, [spec, data]);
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

ComposedChart.XAxis = XAxis;
ComposedChart.YAxis = YAxis;
ComposedChart.Line = Line;
ComposedChart.Area = Area;
ComposedChart.Bar = Bar;
ComposedChart.ReferenceLine = ReferenceLine;
ComposedChart.Tooltip = Tooltip;
ComposedChart.Legend = Legend;
ComposedChart.CartesianGrid = CartesianGrid;

function noValue() {
  return null;
}

/** Formatters may return any node; the chart draws text. */
function nodeText(node: ReactNode) {
  return typeof node === 'string' || typeof node === 'number'
    ? String(node)
    : '';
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

function readParts<Row>(children: ReactNode) {
  const parts = partElements(children);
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
      const props = part.props as ReferenceLineProps;
      const axis = yAxisOf(props.yAxisId);
      references.push({
        value: props.y,
        label:
          typeof props.label === 'string'
            ? props.label
            : (props.label?.value ?? ''),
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
      label: props.name ?? keyName(props.dataKey, index),
      unit: props.unit ?? axis?.unit,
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
  };
}
