import {
  dateTimeFormat,
  formatMetric,
  formatNumber,
  type MetricFormat,
} from '@altertable/data-app/format';

import {
  latestLabelRoom,
  calloutSamples,
  placeCallouts,
  type PlacedCallout,
} from './chart-callouts.ts';
import { chartKeys, type ChartKeys, type ChartXValue } from './chart-keys.ts';
import { withUnit } from './chart-unit.ts';
import { axisValueFormatter, compactValue } from './chart-value-format.ts';
import { chartItemColor, chartPaletteColor } from './chartColor.ts';
import { hasLabel } from './data-warnings.ts';
import { fieldReader } from './row-field.ts';
import { lowerBound, upperBound } from './sorted-search.ts';
import { tickStep } from './tick-step.ts';
import type {
  ChartMark,
  ChartCallout,
  ChartGroupedSeries,
  ChartSeries,
  ChartValueFormat,
  SpecProps,
  SharedProps,
} from './visualization-props.ts';

export type {
  ChartCallout,
  ChartGroupedSeries,
  ChartMark,
  ChartSeries,
  ChartValueFormat,
  ChartXValue,
};

export type ChartInput<Row> = Pick<
  SharedProps<Row, SpecProps<'chart'>>,
  'rows' | 'x' | 'categorical' | 'valueFormat'
> & {
  xFormat?: ChartXFormat;
  series: readonly ChartSeries<Row>[] | ChartGroupedSeries<Row>;
};

/** How a chart labels x values: a metric format for numbers, or a function for
 * every kind of value. */
export type ChartXFormat = MetricFormat | ((value: ChartXValue) => string);

export type SeriesData = {
  id: string;
  label: string;
  mark: ChartMark;
  /** The legend entry that shows, hides, and highlights this series. */
  owner: string;
  hatched: boolean;
  color: string;
  axis: 'start' | 'end';
  stack: string | null;
  callouts: readonly ChartCallout[];
  format: (value: number) => string;
  /** A short label for the plot, such as "$57.6k"; readings keep `format`. */
  short: (value: number) => string;
  /** The formatted value with its unit, for readings. */
  read: (value: number) => string;
  /** Formats this series' value axis. */
  axisFormat: ChartValueFormat | undefined;
  /** Value per sample; NaN where missing. */
  values: Float64Array;
  /** Comparison value per sample, or null without a comparison. */
  previous: Float64Array | null;
  /** Bottom and top of each sample's mark, after stacking. */
  base: Float64Array;
  top: Float64Array;
  /** Reading details per sample, or null without them. */
  details: readonly (string | null)[] | null;
  /** Whether each sample is still accumulating, or null when none are. */
  partial: Uint8Array | null;
};

/** Whether the reader left this series on in the legend. */
export function isSeriesShown(series: SeriesData, hidden: ReadonlySet<string>) {
  return !hidden.has(series.owner);
}

/** Rows parsed once into plain columns: everything else derives from this. */
export type ChartData<Row> = {
  scale: ChartKeys['scale'];
  /** Each sample's row, or the first of them where series come from groups.
   * Sample order is the time order on time charts and the row order otherwise. */
  rows: readonly Row[];
  /** Every row of each sample, or null when each sample has one. */
  groups: readonly (readonly Row[])[] | null;
  /** Epoch milliseconds on time charts, numbers on linear charts, category names otherwise. */
  keys: readonly (number | string)[];
  /** Smallest gap between samples: milliseconds on time charts, a day for one sample. */
  interval: number;
  /** The author's label for a key, or null to label keys automatically. */
  xLabel: ((key: number | string) => string) | null;
  series: readonly SeriesData[];
  /** Rows skipped because their x value, or its pair with a group, is unusable
   * or repeated. */
  skipped: number;
};

/** Every row a sample stands for: one, or one per group. */
export function sampleRows<Row>(
  data: ChartData<Row>,
  index: number
): readonly Row[] {
  return data.groups?.[index] ?? [data.rows[index] as Row];
}

const day = 86_400_000;

export function formatterFor(
  format: ChartValueFormat | undefined
): (value: number) => string {
  if (typeof format === 'function') return format;
  if (format) return value => formatMetric(value, format);
  return value => formatNumber(value);
}

/** Compact thousands and up, so plot labels stay short; functions own their text. */
function shortFormatterFor(
  format: ChartValueFormat | undefined,
  full: (value: number) => string
): (value: number) => string {
  if (typeof format === 'function' || format?.kind === 'ratio') return full;
  return value =>
    Math.abs(value) >= 1000 ? compactValue(value, format) : full(value);
}

function toNumber(value: number | null | undefined) {
  return typeof value === 'number' && Number.isFinite(value) ? value : NaN;
}

/** Parse rows into columns in one pass per series. Times sort ascending;
 * categories keep the order the rows give. */
export function buildChartData<Row>(input: ChartInput<Row>): ChartData<Row> {
  const x = fieldReader(input.x);
  const { scale, keys: rowKeys } = chartKeys(
    input.rows.map(row => x(row)),
    input.categorical
  );
  const { samples, series: measures } =
    'group' in input.series
      ? groupSamples(input.rows, rowKeys, input.series)
      : rowSamples(input.rows, rowKeys, input.series);
  if (scale !== 'category')
    samples.sort((a, b) => (a.key as number) - (b.key as number));
  const rows = samples.map(sample => sample.rows[0]);
  const keys = samples.map(sample => sample.key);
  const kept = samples.reduce((count, sample) => count + sample.rows.length, 0);
  let interval = Infinity;
  if (scale !== 'category')
    for (let index = 1; index < keys.length; index++)
      interval = Math.min(
        interval,
        (keys[index] as number) - (keys[index - 1] as number)
      );
  if (!Number.isFinite(interval)) interval = scale === 'time' ? day : 1;
  const { xFormat } = input;
  const xLabel =
    typeof xFormat === 'function'
      ? (key: number | string) =>
          xFormat(scale === 'time' ? new Date(key as number) : key)
      : xFormat && scale === 'linear'
        ? (key: number | string) => formatMetric(key as number, xFormat)
        : null;

  const chartFormat = formatterFor(input.valueFormat);
  const series = measures.map(({ spec, color, rowOf }): SeriesData => {
    const mark = spec.mark ?? 'line';
    const axis = spec.axis ?? 'start';
    const values = new Float64Array(rows.length);
    const previousValue = spec.previous && fieldReader(spec.previous);
    const previous =
      typeof previousValue === 'function'
        ? new Float64Array(rows.length)
        : null;
    const valueFormat = spec.valueFormat ?? input.valueFormat;
    const format =
      spec.valueFormat === undefined
        ? chartFormat
        : formatterFor(spec.valueFormat);
    const stackKey =
      spec.stack == null ? null : `${axis}:${mark}:${spec.stack}`;
    const unit = spec.unit;
    const readValue = fieldReader(spec.value);
    const detail = spec.detail && fieldReader(spec.detail);
    const seriesRows = rowOf ? samples.map(rowOf) : rows;
    const details = detail
      ? seriesRows.map(row => (row === undefined ? null : detail(row) || null))
      : null;
    const isPartial = spec.partial && fieldReader(spec.partial);
    const partialFlags = isPartial
      ? Uint8Array.from(seriesRows, row =>
          row !== undefined && isPartial(row) ? 1 : 0
        )
      : null;
    for (let index = 0; index < rows.length; index++) {
      const row = seriesRows[index];
      // A group without a row at this sample has no value there, not zero.
      if (row === undefined) {
        values[index] = NaN;
        if (previous) previous[index] = NaN;
        continue;
      }
      values[index] = toNumber(readValue(row));
      if (previous && typeof previousValue === 'function')
        previous[index] = toNumber(previousValue(row));
    }
    return {
      id: spec.id,
      label: spec.label,
      mark,
      owner: spec.partOf ?? spec.id,
      hatched: 'hatched' in spec && spec.hatched === true,
      axis,
      stack: stackKey,
      color,
      callouts: spec.callouts ?? [],
      axisFormat: spec.valueFormat ?? input.valueFormat,
      format,
      short: shortFormatterFor(valueFormat, format),
      read: unit ? value => withUnit(format(value), value, unit) : format,
      values,
      previous,
      base: new Float64Array(rows.length),
      top: values,
      details,
      partial: partialFlags?.includes(1) ? partialFlags : null,
    };
  });
  return {
    scale,
    rows,
    groups: kept === samples.length ? null : samples.map(sample => sample.rows),
    keys,
    interval,
    xLabel,
    series: stackSeries(series, noneHidden),
    skipped: input.rows.length - kept,
  };
}

type Sample<Row> = { key: number | string; rows: [Row, ...Row[]] };

/** A series to read, with its color and which of a sample's rows it reads:
 * the only one, unless the series is a group. */
type Measure<Row> = {
  spec: ChartSeries<Row>;
  color: string;
  rowOf: ((sample: Sample<Row>) => Row | undefined) | null;
};

type Samples<Row> = { samples: Sample<Row>[]; series: Measure<Row>[] };

/** One sample per row, read by every series. The first row of a repeated key stays. */
function rowSamples<Row>(
  rows: readonly Row[],
  keys: ChartKeys['keys'],
  series: readonly ChartSeries<Row>[]
): Samples<Row> {
  const seen = new Set<number | string>();
  const samples: Sample<Row>[] = [];
  for (const [index, row] of rows.entries()) {
    const key = keys[index] ?? null;
    if (key === null || seen.has(key)) continue;
    seen.add(key);
    samples.push({ key, rows: [row] });
  }
  return {
    samples,
    series: series.map((spec, position) => ({
      spec,
      color: spec.color ?? chartPaletteColor(position),
      rowOf: null,
    })),
  };
}

/** One sample per key, holding a row per group, and one series per group. */
function groupSamples<Row>(
  rows: readonly Row[],
  keys: ChartKeys['keys'],
  { group, groupOrder = [], ...measure }: ChartGroupedSeries<Row>
): Samples<Row> {
  const readGroup = fieldReader(group);
  const samples = new Map<number | string, Sample<Row>>();
  const groups = new Map<string, Map<number | string, Row>>(
    groupOrder.map(id => [id, new Map()])
  );
  for (const [index, row] of rows.entries()) {
    const key = keys[index] ?? null;
    const id = readGroup(row);
    if (key === null || !hasLabel(id)) continue;
    let members = groups.get(id);
    if (!members) groups.set(id, (members = new Map()));
    if (members.has(key)) continue;
    members.set(key, row);
    const sample = samples.get(key);
    if (sample) sample.rows.push(row);
    else samples.set(key, { key, rows: [row] });
  }
  return {
    samples: [...samples.values()],
    // A group in `groupOrder` without rows is not drawn, but keeps its color.
    series: [...groups]
      .map(([id, members], position) => ({
        spec: { ...measure, id, label: id },
        color: chartItemColor(id, position),
        rowOf: (sample: Sample<Row>) => members.get(sample.key),
        empty: members.size === 0,
      }))
      .filter(item => !item.empty),
  };
}

const noneHidden: ReadonlySet<string> = new Set();

/** The chart with each stack rebuilt from its shown series, so hiding one
 * lowers the series above it instead of leaving a gap. */
export function stackShown<Row>(
  data: ChartData<Row>,
  hidden: ReadonlySet<string>
): ChartData<Row> {
  const hidesStacked = data.series.some(
    item => item.stack != null && !isSeriesShown(item, hidden)
  );
  return hidesStacked
    ? { ...data, series: stackSeries(data.series, hidden) }
    : data;
}

/** Sets each stacked series' base and top: shown series in a stack add up,
 * positive values upward and negative ones downward. */
function stackSeries(
  series: readonly SeriesData[],
  hidden: ReadonlySet<string>
): SeriesData[] {
  const stacks = new Map<string, { up: Float64Array; down: Float64Array }>();
  return series.map(item => {
    if (item.stack == null || !isSeriesShown(item, hidden)) return item;
    const length = item.values.length;
    let stack = stacks.get(item.stack);
    if (!stack) {
      stack = { up: new Float64Array(length), down: new Float64Array(length) };
      stacks.set(item.stack, stack);
    }
    const base = new Float64Array(length);
    const top = new Float64Array(length);
    for (let index = 0; index < length; index++) {
      const value = item.values[index] ?? NaN;
      if (!Number.isFinite(value)) {
        top[index] = value;
        continue;
      }
      const side = value >= 0 ? stack.up : stack.down;
      base[index] = side[index] ?? 0;
      side[index] = (side[index] ?? 0) + value;
      top[index] = side[index] ?? 0;
    }
    return { ...item, base, top };
  });
}

/** Nice evenly spaced ticks that cover [min, max]. */
export function valueTicks(min: number, max: number, count: number) {
  if (min === max) {
    if (min === 0) return { domain: [0, 1] as const, ticks: [0, 1] };
    const pad = Math.abs(min) * 0.1;
    return valueTicks(min - pad, max + pad, count);
  }
  const step = tickStep(min, max, Math.max(2, count));
  // tickStep returns the reciprocal, negated, for steps below one.
  const size = step < 0 ? -1 / step : step;
  const start = Math.floor(min / size) * size;
  const end = Math.ceil(max / size) * size;
  const ticks: number[] = [];
  const precision = 10 ** Math.max(0, -Math.floor(Math.log10(size)) + 1);
  for (let tick = start; tick <= end + size / 2; tick += size)
    // Adding 0 turns a rounded -0 into 0, which would format as "-0".
    ticks.push(Math.round(tick * precision) / precision + 0);
  return { domain: [start, end] as const, ticks };
}

/** Without a height, a horizontal chart is as tall as its rows need. */
export type ChartSize = { width: number; height: number | undefined };

export type ChartView = {
  /** Series the reader turned off in the legend. */
  hidden: ReadonlySet<string>;
  /** Visible time window in epoch milliseconds, or null for all samples. */
  zoom: readonly [number, number] | null;
  /** Rounding of each bar's outer end, in pixels. */
  barRadius: number;
  /** Draws a row per sample, with bars growing across the plot. */
  horizontal: boolean;
  /** Whether a horizontal chart needs room above its rows to name references. */
  hasReferences: boolean;
};

type ValueAxis = {
  side: 'start' | 'end';
  ticks: readonly number[];
  labels: readonly string[];
  /** The pixel of a value: its y, or its x in a horizontal chart. */
  toPixel: (value: number) => number;
  /** The value at the plot's end: the last tick, or just past the highest value. */
  high: number;
  width: number;
};

type XTick = {
  x: number;
  label: string;
  /** Where the label centers: the tick, moved inward at the chart's edges. */
  labelX: number;
};

type PlotRect = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

type SeriesShape = {
  series: SeriesData;
  line: string | null;
  /** Dashed path through partial samples and their joins. */
  partialLine: string | null;
  area: string | null;
  bars: string | null;
  partialBars: string | null;
  previous: string | null;
  /** Bars at the comparison values, each beside the bar it compares with. */
  previousBars: string | null;
  /** Pixel of each sample's value, NaN where missing: its y, or its x in a
   * horizontal chart. */
  y: Float64Array;
  previousY: Float64Array | null;
  /** From a sample's center to the center of this series' bar. */
  barCenter: number;
};

/** Everything the plot draws, for one data, size, and view. */
export type ChartLayout = {
  width: number;
  height: number;
  /** What only a horizontal chart draws; null when samples are columns. */
  horizontal: ChartRowsLayout | null;
  plot: PlotRect;
  /** Pixel of each sample's center: its x, or its y in a horizontal chart. */
  x: Float64Array;
  /** Samples drawn, inclusive start and exclusive end. */
  start: number;
  end: number;
  axes: readonly ValueAxis[];
  xTicks: readonly XTick[];
  /** Labeled values of a column chart; rows write theirs in `horizontal`. */
  callouts: readonly PlacedCallout[];
  shapes: readonly SeriesShape[];
  /** Band width on category charts and bar charts; 0 otherwise. */
  band: number;
  /** How comparisons draw: as bars beside bars, as dashed lines, or not at all. */
  comparison: 'pairs' | 'line' | null;
  /** Maps a time or linear key to pixels; null on category charts. */
  timeToX: ((time: number) => number) | null;
  xToTime: ((x: number) => number) | null;
};

/** The text of a horizontal chart. */
type ChartRowsLayout = {
  /** Each row's name, with the room it has: before its bars, or above them when
   * names are long. */
  names: readonly { y: number; width: number; label: string }[];
  /** Value ticks by axis side, thinned to fit. */
  ticks: Record<'start' | 'end', readonly XTick[]>;
  /** Values at the ends of bars: of every bar when there is one series, else
   * those its callouts ask for. */
  values: readonly {
    x: number;
    y: number;
    anchor: 'start' | 'end';
    label: string;
    owner: string;
  }[];
};

export type ChartTextMeasure = (
  text: string,
  variant?: 'value' | 'note'
) => number;

/** Fit labels and marks for one size. Runs per data change, resize, zoom, or legend toggle,
 * never per pointer move. */
export function layoutChart<Row>(
  data: ChartData<Row>,
  size: ChartSize,
  view: ChartView,
  measure: ChartTextMeasure
): ChartLayout {
  const shown = data.series.filter(series =>
    isSeriesShown(series, view.hidden)
  );
  const hasBars = shown.some(series => series.mark === 'bar');
  const count = data.keys.length;
  const room = view.horizontal
    ? rowRoom(data, size, view.hasReferences, measure)
    : null;
  const height = size.height ?? room?.height ?? 0;

  let start = 0;
  let end = count;
  let domain: readonly [number, number] | null = null;
  if (!room && data.scale !== 'category' && count > 0) {
    const first = data.keys[0] as number;
    const last = data.keys[count - 1] as number;
    const pad = hasBars ? data.interval / 2 : 0;
    domain = (data.scale === 'time' && view.zoom) || [first - pad, last + pad];
    if (domain[0] === domain[1]) {
      const half = data.scale === 'time' ? day / 2 : 0.5;
      domain = [domain[0] - half, domain[1] + half];
    }
    start = lowerBound(data.keys as readonly number[], domain[0]);
    end = upperBound(data.keys as readonly number[], domain[1]);
  }

  const top = room ? room.top : axisRoom;
  const tickCount = Math.max(
    2,
    room
      ? Math.floor((size.width - room.left - room.right) / 72)
      : Math.round((height - top - axisRoom) / 56)
  );
  const hasEndAxis = data.series.some(series => series.axis === 'end');
  const axes: ValueAxis[] = [];
  for (const side of ['start', 'end'] as const) {
    const onAxis = shown.filter(series => series.axis === side);
    if (onAxis.length === 0) continue;
    let min = Infinity;
    let max = -Infinity;
    let includeZero = false;
    for (const series of onAxis) {
      if (series.mark !== 'line') includeZero = true;
      for (let index = start; index < end; index++) {
        const high = series.top[index] ?? NaN;
        const low = series.mark === 'line' ? high : (series.base[index] ?? NaN);
        const before = series.previous?.[index] ?? NaN;
        for (const value of [high, low, before]) {
          if (!Number.isFinite(value)) continue;
          if (value < min) min = value;
          if (value > max) max = value;
        }
      }
    }
    if (!Number.isFinite(min)) [min, max] = [0, 1];
    // Lines keep zero in view unless the values sit in a narrow band far from it.
    const narrow = min > 0 && (max - min) / max < 0.25;
    if (includeZero || !narrow) {
      min = Math.min(0, min);
      max = Math.max(0, max);
    }
    const { ticks } = valueTicks(min, max, tickCount);
    const format = onAxis[0]?.axisFormat;
    const labels =
      typeof format === 'function'
        ? ticks.map(tick => format(tick))
        : ticks.map(axisValueFormatter(ticks, format));
    const width =
      Math.ceil(Math.max(...labels.map(label => measure(label)))) + 12;
    let high = ticks.at(-1) ?? 1;
    const step = high - (ticks.at(-2) ?? 0);
    // A mostly empty last step ends just past the highest value instead, so the
    // data gets the height. Two axes keep sharing gridlines, and a reference
    // may sit in that step.
    if (
      !room &&
      !hasEndAxis &&
      !view.hasReferences &&
      ticks.length >= 4 &&
      high - max > step / 4
    ) {
      ticks.pop();
      labels.pop();
      high = max + step / 10;
    }
    axes.push({ side, ticks, labels, width, high, toPixel: () => 0 });
  }

  const startAxis = axes.find(axis => axis.side === 'start');
  const endAxis = axes.find(axis => axis.side === 'end');
  // A chart measured before layout, or in a hidden panel, has no room: its
  // plot collapses to a line instead of turning inside out.
  const left = room?.left ?? startAxis?.width ?? 8;
  // The latest values read beside their points when the right side is free.
  const latestRoom =
    room || hasEndAxis ? 0 : latestLabelRoom(data, size, measure);
  const right = room?.right ?? endAxis?.width ?? Math.max(16, latestRoom);
  const plot: PlotRect = {
    left,
    right: Math.max(left, size.width - right),
    top,
    bottom: Math.max(top, height - axisRoom),
  };
  const plotWidth = Math.max(1, plot.right - plot.left);
  const plotHeight = Math.max(1, plot.bottom - plot.top);
  for (const axis of axes) {
    const low = axis.ticks[0] ?? 0;
    const span = axis.high - low || 1;
    axis.toPixel = room
      ? value => plot.left + ((value - low) / span) * plotWidth
      : value => plot.bottom - ((value - low) / span) * plotHeight;
  }

  const x = new Float64Array(count);
  let band = 0;
  let timeToX: ChartLayout['timeToX'] = null;
  let xToTime: ChartLayout['xToTime'] = null;
  if (domain) {
    const [low, high] = domain;
    const span = high - low;
    timeToX = time => plot.left + ((time - low) / span) * plotWidth;
    xToTime = pixel => low + ((pixel - plot.left) / plotWidth) * span;
    for (let index = 0; index < count; index++)
      x[index] = timeToX(data.keys[index] as number);
    band = hasBars ? (data.interval / span) * plotWidth : 0;
  } else {
    const origin = room ? plot.top : plot.left;
    band = (room ? plotHeight : plotWidth) / Math.max(1, count);
    for (let index = 0; index < count; index++)
      x[index] = origin + band * (index + 0.5);
  }

  const shapes = data.series.map(series => {
    const axis = series.axis === 'end' ? endAxis : startAxis;
    const toPixel = axis?.toPixel ?? (() => plot.bottom);
    const y = new Float64Array(count);
    for (let index = 0; index < count; index++)
      y[index] = toPixel(series.top[index] ?? NaN);
    const previousY = series.previous
      ? Float64Array.from(series.previous, toPixel)
      : null;
    const isShown = isSeriesShown(series, view.hidden);
    const { partial } = series;
    function isPartial(from: Point, to: Point) {
      return Boolean(partial?.[from[2]] || partial?.[to[2]]);
    }
    // Curves never cross zero between points, as through an axis.
    const zero = toPixel(0);
    function drawLine(draws: (from: Point, to: Point) => boolean) {
      return linePath(x, y, start, end, plotWidth, zero, draws);
    }
    const isLine = isShown && series.mark !== 'bar';
    return {
      series,
      y,
      previousY,
      line: isLine ? drawLine((from, to) => !isPartial(from, to)) : null,
      partialLine: isLine && partial ? drawLine(isPartial) : null,
      partialBars: null as string | null,
      area:
        isShown && series.mark === 'area'
          ? areaPath(
              x,
              y,
              Float64Array.from(series.base, toPixel),
              start,
              end,
              plotWidth,
              zero
            )
          : null,
      bars: null as string | null,
      barCenter: 0,
      // Bars pair with a comparison bar, or fall back to a dashed line, below.
      previousBars: null as string | null,
      previous:
        isLine && previousY
          ? linePath(x, previousY, start, end, plotWidth, zero)
          : null,
    };
  });

  // Bars side by side share each band; a stack takes one slot.
  const slots: string[] = [];
  for (const shape of shapes) {
    const { series } = shape;
    if (series.mark !== 'bar' || !isSeriesShown(series, view.hidden)) continue;
    const slot = series.stack ?? series.id;
    if (!slots.includes(slot)) slots.push(slot);
  }
  // Names above their bars take the start of each row.
  const nameRoom = room?.nameHeight ?? 0;
  const barRoom = Math.max(1, band - nameRoom);
  const drawBar = room ? rowBarPath : barPath;
  const barGap = barRoom > 6 ? Math.min(barRoom * 0.25, 12) : 0;
  const slotWidth = Math.max(1, (barRoom - barGap) / Math.max(1, slots.length));
  for (const shape of shapes) {
    const { series } = shape;
    if (series.mark !== 'bar' || !isSeriesShown(series, view.hidden)) continue;
    const axis = series.axis === 'end' ? endAxis : startAxis;
    const toPixel = axis?.toPixel ?? (() => plot.bottom);
    const slot = slots.indexOf(series.stack ?? series.id);
    const offset = -band / 2 + nameRoom + barGap / 2 + slot * slotWidth;
    const inner = slots.length > 1 && slotWidth > 4 ? 1 : 0;
    let path = '';
    let partialPath = '';
    let pairedPath = '';
    const radius = Math.max(0, Math.min(view.barRadius, slotWidth / 2));
    const slotInner = slotWidth - inner;
    // A comparison bar stands beside each bar, before it, while both stay
    // legible; stacked or narrow bars compare against a dashed line instead,
    // which rows never draw.
    const paired =
      shape.previousY !== null &&
      series.stack == null &&
      (room !== null || slotInner >= 12);
    const previousWidth = paired ? Math.round(slotInner * 0.38) : 0;
    const pairGap = paired ? (slotInner >= 24 ? 2 : 1) : 0;
    shape.barCenter =
      offset + (inner + previousWidth + pairGap + slotInner) / 2;
    const previousRadius = Math.min(radius, previousWidth / 2);
    for (let index = start; index < end; index++) {
      const slotLeft = (x[index] ?? 0) + offset + inner / 2;
      const left = slotLeft + previousWidth + pairGap;
      const width = slotInner - previousWidth - pairGap;
      const value = series.values[index] ?? NaN;
      const drawn = Number.isFinite(value) && value !== 0;
      const y0 = toPixel(series.base[index] ?? 0);
      const y1 = drawn ? toPixel(series.top[index] ?? 0) : y0;
      const before = shape.previousY?.[index] ?? NaN;
      if (paired && Number.isFinite(before) && Math.abs(before - y0) > 0.5)
        pairedPath += drawBar(
          slotLeft,
          previousWidth,
          y0,
          before,
          previousRadius
        );
      if (!drawn) continue;
      // Only the outer end of a bar is rounded; stacked segments meet flat.
      const isOuter =
        series.stack == null ||
        isOuterSegment(shapes, series, index, view.hidden);
      const bar = drawBar(left, width, y0, y1, isOuter ? radius : 0);
      if (series.partial?.[index]) partialPath += bar;
      else path += bar;
    }
    shape.bars = path;
    shape.partialBars = partialPath || null;
    shape.previousBars = pairedPath || null;
    if (shape.previousY && !paired && !room)
      shape.previous = linePath(
        x,
        shape.previousY,
        start,
        end,
        plotWidth,
        toPixel(0)
      );
  }
  const compared = shapes.filter(
    shape => shape.previousY && isSeriesShown(shape.series, view.hidden)
  );

  const base = {
    width: size.width,
    height,
    plot,
    x,
    start,
    end,
    axes,
    shapes,
    band,
  };
  if (room)
    return {
      ...base,
      horizontal: layoutRows(data, base, room, view.hidden, measure),
      callouts: [],
      xTicks: [],
      comparison: compared.length === 0 ? null : 'pairs',
      timeToX,
      xToTime,
    };
  const xTicks = fitTickLabels(
    data.scale === 'time' && domain
      ? timeAxisTicks(domain, plot, measure, data.interval, data.xLabel)
      : sampleTicks(data, x, start, end, measure),
    size.width,
    measure
  );

  return {
    ...base,
    horizontal: null,
    callouts: placeCallouts(base, latestRoom > 0, measure),
    xTicks,
    comparison:
      compared.length === 0
        ? null
        : compared.every(shape => shape.previous === null)
          ? 'pairs'
          : 'line',
    timeToX,
    xToTime,
  };
}

/** Room for an axis's labels, or for value labels above the plot. */
const axisRoom = 28;
const rowGap = 12;

type RowRoom = {
  height: number;
  top: number;
  left: number;
  right: number;
  /** Room each row gives its name above its bars; 0 when names sit before them. */
  nameHeight: number;
};

/** The room a horizontal chart's text takes. It counts hidden series too, so
 * toggling one never resizes the chart. */
function rowRoom<Row>(
  data: ChartData<Row>,
  size: ChartSize,
  hasReferences: boolean,
  measure: ChartTextMeasure
): RowRoom {
  let widest = 0;
  for (let index = 0; index < data.keys.length; index++)
    widest = Math.max(widest, measure(sampleLabel(data, index)));
  const beside = widest + rowGap <= size.width * 0.4;
  const nameHeight = beside ? 0 : 20;
  let before = 0;
  let after = 0;
  let paired = false;
  const slots = new Set<string>();
  for (const series of data.series) {
    slots.add(series.stack ?? series.id);
    paired ||= series.previous !== null;
    for (const index of labeledSamples(data, series)) {
      const value = series.values[index] ?? NaN;
      if (!Number.isFinite(value)) continue;
      const width = measure(series.short(value)) + 12;
      if (value < 0) before = Math.max(before, width);
      else after = Math.max(after, width);
    }
  }
  const hasEndAxis = data.series.some(series => series.axis === 'end');
  const barHeight = paired ? 24 : slots.size > 1 ? 14 : 20;
  const rowHeight = nameHeight + slots.size * barHeight + rowGap;
  const top = (hasEndAxis ? axisRoom : 4) + (hasReferences ? 16 : 0);
  return {
    height: top + data.keys.length * rowHeight + axisRoom,
    top,
    left: (beside ? Math.ceil(widest) + rowGap : 0) + Math.ceil(before),
    right: Math.max(rowGap, Math.ceil(after)),
    nameHeight,
  };
}

/** The samples whose values a horizontal chart writes out. */
function labeledSamples<Row>(data: ChartData<Row>, series: SeriesData) {
  const count = data.keys.length;
  if (data.series.length === 1)
    return Array.from({ length: count }, (_, index) => index);
  const found = calloutSamples(series.top, 0, count);
  return [...new Set(series.callouts.flatMap(kind => found[kind] ?? []))];
}

/** Places the names, ticks, and values of a horizontal chart. */
function layoutRows<Row>(
  data: ChartData<Row>,
  layout: Pick<
    ChartLayout,
    'width' | 'plot' | 'x' | 'axes' | 'shapes' | 'band'
  >,
  room: RowRoom,
  hidden: ReadonlySet<string>,
  measure: ChartTextMeasure
): ChartRowsLayout {
  const { width, plot, x, axes, shapes, band } = layout;
  // A set height can leave rows less room than a line of text.
  const stride = Math.max(1, Math.ceil(16 / Math.max(1, band)));
  const names: ChartRowsLayout['names'][number][] = [];
  for (let index = 0; index < x.length; index += stride) {
    const center = x[index] ?? 0;
    const label = sampleLabel(data, index);
    names.push(
      room.nameHeight
        ? {
            y: center - band / 2 + rowGap / 2 + room.nameHeight / 2 - 3,
            width,
            label: shorten(label, width, measure),
          }
        : { y: center, width: plot.left, label }
    );
  }
  function ticksOf(side: 'start' | 'end') {
    const axis = axes.find(item => item.side === side);
    return fitTickLabels(
      (axis?.ticks ?? []).map((tick, index) => ({
        x: axis?.toPixel(tick) ?? 0,
        label: axis?.labels[index] ?? '',
      })),
      width,
      measure
    );
  }
  const values: ChartRowsLayout['values'][number][] = [];
  for (const { series, y, barCenter } of shapes) {
    if (!isSeriesShown(series, hidden)) continue;
    for (const index of labeledSamples(data, series)) {
      const value = series.values[index] ?? NaN;
      if (!Number.isFinite(value) || index % stride !== 0) continue;
      values.push({
        x: (y[index] ?? 0) + (value < 0 ? -6 : 6),
        y: (x[index] ?? 0) + barCenter,
        anchor: value < 0 ? 'end' : 'start',
        label: series.short(value),
        owner: series.owner,
      });
    }
  }
  return {
    names,
    ticks: { start: ticksOf('start'), end: ticksOf('end') },
    values,
  };
}

function isOuterSegment(
  shapes: readonly SeriesShape[],
  series: SeriesData,
  index: number,
  hidden: ReadonlySet<string>
) {
  const value = series.values[index] ?? 0;
  const top = series.top[index] ?? 0;
  for (const other of shapes) {
    const candidate = other.series;
    if (
      candidate === series ||
      candidate.stack !== series.stack ||
      !isSeriesShown(candidate, hidden)
    )
      continue;
    const otherValue = candidate.values[index] ?? NaN;
    if (!Number.isFinite(otherValue) || otherValue === 0) continue;
    if (Math.sign(otherValue) !== Math.sign(value)) continue;
    const otherTop = candidate.top[index] ?? 0;
    if (value > 0 ? otherTop > top : otherTop < top) return false;
  }
  return true;
}

function barPath(
  left: number,
  width: number,
  y0: number,
  y1: number,
  radius: number
) {
  const right = left + width;
  const up = y1 < y0;
  const r = Math.min(radius, Math.abs(y0 - y1));
  if (r <= 0) return `M${left},${y0}V${y1}H${right}V${y0}Z`;
  const sign = up ? 1 : -1;
  return (
    `M${left},${y0}V${y1 + sign * r}` +
    `Q${left},${y1} ${left + r},${y1}H${right - r}` +
    `Q${right},${y1} ${right},${y1 + sign * r}V${y0}Z`
  );
}

/** `barPath` for a bar that grows across: its rounded end is at `x1`. */
function rowBarPath(
  top: number,
  thickness: number,
  x0: number,
  x1: number,
  radius: number
) {
  const bottom = top + thickness;
  const r = Math.min(radius, Math.abs(x0 - x1));
  if (r <= 0) return `M${x0},${top}H${x1}V${bottom}H${x0}Z`;
  const sign = x1 > x0 ? -1 : 1;
  return (
    `M${x0},${top}H${x1 + sign * r}` +
    `Q${x1},${top} ${x1},${top + r}V${bottom - r}` +
    `Q${x1},${bottom} ${x1 + sign * r},${bottom}H${x0}Z`
  );
}

/** The sample whose center is nearest a pixel, or undefined without samples in view. */
export function nearestSample(layout: ChartLayout, pixel: number) {
  const { x, start, end } = layout;
  if (end <= start) return undefined;
  let low = start;
  let high = end - 1;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if ((x[middle] ?? 0) < pixel) low = middle + 1;
    else high = middle;
  }
  const before = low - 1;
  return before >= start &&
    Math.abs((x[before] ?? 0) - pixel) <= Math.abs((x[low] ?? 0) - pixel)
    ? before
    : low;
}

/** Smooth path through finite samples; gaps break the line.
 * Dense series keep each pixel column's first, lowest, highest, and last
 * sample, so the shape stays exact while the path stays small. `draws`
 * picks stretches of one curve, so solid and dashed strokes meet without a corner. */
function linePath(
  x: Float64Array,
  y: Float64Array,
  start: number,
  end: number,
  plotWidth: number,
  edge: number,
  draws?: (from: Point, to: Point) => boolean
): string {
  const runs = finiteRuns(x, y, start, end, plotWidth);
  let path = '';
  for (const run of runs) path += smoothPath(run, edge, draws);
  return path;
}

function areaPath(
  x: Float64Array,
  y: Float64Array,
  base: Float64Array,
  start: number,
  end: number,
  plotWidth: number,
  edge: number
): string {
  let path = '';
  for (const run of finiteRuns(x, y, start, end, plotWidth)) {
    const first = run[0];
    const last = run.at(-1);
    if (!first || !last) continue;
    path += smoothPath(run, edge);
    const floor = run.map(([px, , index]) => [px, base[index] ?? 0] as const);
    const level = floor[0]?.[1] ?? 0;
    // A flat base closes straight. A stacked one curves with the series below,
    // so the two meet without a gap or an overlap.
    path += floor.every(point => point[1] === level)
      ? `L${last[0]},${level}L${first[0]},${level}Z`
      : `L${smoothPath(floor.toReversed(), edge).slice(1)}Z`;
  }
  return path;
}

type Point = [x: number, y: number, index: number];

function finiteRuns(
  x: Float64Array,
  y: Float64Array,
  start: number,
  end: number,
  plotWidth: number
): Point[][] {
  const dense = end - start > plotWidth * 2;
  const runs: Point[][] = [];
  let run: Point[] = [];
  let column = NaN;
  let bucket: Point[] = [];
  function flush() {
    if (bucket.length === 0) return;
    if (bucket.length <= 4) run.push(...bucket);
    else {
      let low = bucket[0] as Point;
      let high = low;
      for (const point of bucket) {
        if (point[1] < low[1]) low = point;
        if (point[1] > high[1]) high = point;
      }
      const ends = [bucket[0] as Point, low, high, bucket.at(-1) as Point];
      ends.sort((a, b) => a[2] - b[2]);
      for (const point of ends) if (run.at(-1) !== point) run.push(point);
    }
    bucket = [];
  }
  for (
    let index = Math.max(0, start - 1);
    index < Math.min(x.length, end + 1);
    index++
  ) {
    const px = x[index] ?? NaN;
    const py = y[index] ?? NaN;
    if (!Number.isFinite(py)) {
      flush();
      if (run.length) runs.push(run);
      run = [];
      continue;
    }
    const point: Point = [px, py, index];
    if (!dense) {
      run.push(point);
      continue;
    }
    const nextColumn = Math.floor(px);
    if (nextColumn !== column) {
      flush();
      column = nextColumn;
    }
    bucket.push(point);
  }
  flush();
  if (run.length) runs.push(run);
  return runs;
}

/** A smooth curve through every point. It follows a natural cubic spline, with
 * each slope limited so the curve strays at most a pixel past the two
 * points it joins. It never crosses `edge`, a y with every point on one side,
 * such as the pixel of zero. `draws` picks the stretches to draw. */
export function smoothPath<
  Point extends readonly [x: number, y: number, ...rest: number[]],
>(
  points: readonly Point[],
  edge?: number,
  draws: (from: Point, to: Point) => boolean = () => true
): string {
  const count = points.length;
  const first = points[0];
  if (!first) return '';
  if (count === 1)
    return draws(first, first) ? `M${first[0] - 1},${first[1]}h2` : '';
  const slopes = count === 2 || count > 4000 ? null : curveSlopes(points, edge);
  let path = '';
  let joined = false;
  for (let index = 0; index < count - 1; index++) {
    const a = points[index] as Point;
    const b = points[index + 1] as Point;
    if (!draws(a, b)) {
      joined = false;
      continue;
    }
    if (!joined) path += `M${a[0]},${a[1]}`;
    joined = true;
    if (slopes) {
      const third = (b[0] - a[0]) / 3;
      path +=
        `C${a[0] + third},${a[1] + third * (slopes[index] ?? 0)} ` +
        `${b[0] - third},${b[1] - third * (slopes[index + 1] ?? 0)} ` +
        `${b[0]},${b[1]}`;
    } else path += `L${b[0]},${b[1]}`;
  }
  return path;
}

/** How far a curve may bulge past the data between two points, in pixels. It
 * lets peaks round off between samples without inventing a visible one. */
const curveBulge = 1;

/** The curve's slope at each point: the spline's, within the limits that
 * `smoothPath` keeps. */
function curveSlopes(
  points: readonly (readonly [x: number, y: number, ...rest: number[]])[],
  edge: number | undefined
) {
  const count = points.length;
  const widths = new Float64Array(count - 1);
  const secants = new Float64Array(count - 1);
  let lowest = Infinity;
  let highest = -Infinity;
  for (let index = 0; index < count - 1; index++) {
    const a = points[index] as (typeof points)[number];
    const b = points[index + 1] as (typeof points)[number];
    const dx = b[0] - a[0];
    // Points that share an x still need a finite weight in the spline.
    widths[index] = Math.max(Math.abs(dx), 1e-3);
    secants[index] = dx === 0 ? 0 : (b[1] - a[1]) / dx;
    lowest = Math.min(lowest, a[1], b[1]);
    highest = Math.max(highest, a[1], b[1]);
  }
  const top = edge !== undefined && edge <= lowest ? edge : -Infinity;
  const bottom = edge !== undefined && edge >= highest ? edge : Infinity;
  const slopes = splineSlopes(widths, secants);
  for (let index = 0; index < count; index++) {
    const y = (points[index] as (typeof points)[number])[1];
    const left = secants[index - 1] ?? secants[index] ?? 0;
    const right = secants[index] ?? left;
    const width = Math.max(widths[index - 1] ?? 0, widths[index] ?? 0);
    // Between the slopes on either side, straight stretches stay straight. Up
    // to 3 times the gentler one, the curve never passes the data
    // (Fritsch–Carlson); each unit past that adds at most a quarter of the
    // width to the bulge. Level points stay level.
    const gentle =
      left * right <= 0
        ? 0
        : Math.sign(left) * Math.min(Math.abs(left), Math.abs(right));
    const steep =
      Math.sign(gentle) *
      Math.min(3 * Math.abs(gentle), Math.max(Math.abs(left), Math.abs(right)));
    const slack = left === 0 && right === 0 ? 0 : (4 * curveBulge) / width;
    // Control points sit a third of the width away. On the near side of the
    // edge, they keep the whole curve there too.
    const reach = (3 * Math.min(y - top, bottom - y)) / width;
    const low = Math.max(Math.min(gentle, steep) - slack, -reach);
    const high = Math.min(Math.max(gentle, steep) + slack, reach);
    slopes[index] = Math.min(high, Math.max(low, slopes[index] ?? 0));
  }
  return slopes;
}

/** The slope at each point of a natural cubic spline, whose bend changes
 * without a jump anywhere. Solves its tridiagonal system in one pass each way. */
function splineSlopes(widths: Float64Array, secants: Float64Array) {
  const last = widths.length;
  const slopes = new Float64Array(last + 1);
  const carried = new Float64Array(last + 1);
  for (let index = 0; index <= last; index++) {
    const before = index > 0 ? 1 / (widths[index - 1] ?? 1) : 0;
    const after = index < last ? 1 / (widths[index] ?? 1) : 0;
    const pivot = 2 * (before + after) - before * (carried[index - 1] ?? 0);
    carried[index] = after / pivot;
    slopes[index] =
      (3 *
        (before * (secants[index - 1] ?? 0) + after * (secants[index] ?? 0)) -
        before * (slopes[index - 1] ?? 0)) /
      pivot;
  }
  for (let index = last - 1; index >= 0; index--)
    slopes[index] =
      (slopes[index] ?? 0) - (carried[index] ?? 0) * (slopes[index + 1] ?? 0);
  return slopes;
}

/** Keep labels inside the chart, and drop any that would touch its neighbor. */
function fitTickLabels(
  ticks: readonly Omit<XTick, 'labelX'>[],
  width: number,
  measure: ChartTextMeasure
): XTick[] {
  const fitted: XTick[] = [];
  let previousEnd = -Infinity;
  for (const tick of ticks) {
    const half = measure(tick.label) / 2;
    const labelX = Math.min(width - half, Math.max(half, tick.x));
    if (labelX - half < previousEnd + 12) continue;
    fitted.push({ ...tick, labelX });
    previousEnd = labelX + half;
  }
  return fitted;
}

/** One tick per sample, thinned to fit: categories and linear offsets name each sample. */
function sampleTicks<Row>(
  data: ChartData<Row>,
  x: Float64Array,
  start: number,
  end: number,
  measure: ChartTextMeasure
): Omit<XTick, 'labelX'>[] {
  const labels: string[] = [];
  for (let index = start; index < end; index++)
    labels.push(sampleLabel(data, index));
  const widest = labels.reduce(
    (max, label) => Math.max(max, measure(label)),
    0
  );
  const span = (x[end - 1] ?? 0) - (x[start] ?? 0);
  const step = end - start > 1 ? span / (end - start - 1) : Infinity;
  // Categories keep every name while each has room for a few characters, shortened to fit.
  const room = step - 12;
  if (data.scale === 'category' && widest > room && room >= 40)
    return labels.map((label, offset) => ({
      x: x[start + offset] ?? 0,
      label: shorten(label, room, measure),
    }));
  const stride = Math.max(1, Math.ceil((Math.min(widest, 120) + 12) / step));
  const ticks: Omit<XTick, 'labelX'>[] = [];
  for (let index = start; index < end; index += stride)
    ticks.push({ x: x[index] ?? 0, label: labels[index - start] ?? '' });
  return ticks;
}

/** The label, cut with an ellipsis to fit `width`. */
function shorten(label: string, width: number, measure: ChartTextMeasure) {
  if (measure(label) <= width) return label;
  let low = 0;
  let high = label.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (measure(`${label.slice(0, middle).trimEnd()}…`) <= width) low = middle;
    else high = middle - 1;
  }
  return `${label.slice(0, low).trimEnd()}…`;
}

function formatUtc(time: number, options: Intl.DateTimeFormatOptions) {
  return dateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(time);
}

const minute = 60_000;
const hour = 3_600_000;
const week = 7 * day;
/** Calendar steps from fine to coarse; the axis takes the finest that fits. */
const timeSteps: readonly { size: number; next: (time: number) => number }[] = [
  ...[1, 5, 15, 30].map(count => fixedStep(count * minute)),
  ...[1, 3, 6, 12].map(count => fixedStep(count * hour)),
  fixedStep(day),
  fixedStep(2 * day),
  {
    size: week,
    // Weeks start on Monday, the ISO 8601 first day.
    next: time => {
      const weekday = (new Date(time).getUTCDay() + 6) % 7;
      const monday = Math.floor(time / day) * day - weekday * day;
      return monday >= time ? monday : monday + week;
    },
  },
  ...[1, 3, 6].map(count => monthStep(count)),
  ...[1, 2, 5, 10].map(count => yearStep(count)),
];

function fixedStep(size: number) {
  return { size, next: (time: number) => Math.ceil(time / size) * size };
}

function monthStep(months: number) {
  return {
    size: months * 30 * day,
    next: (time: number) => {
      const date = new Date(time);
      const month =
        Math.ceil(
          (date.getUTCMonth() + (date.getUTCDate() > 1 || time % day ? 1 : 0)) /
            months
        ) * months;
      return Date.UTC(date.getUTCFullYear(), month, 1);
    },
  };
}

/** Every `years` years, on January 1 of years divisible by `years`. Sized in
 * 30-day months, like monthStep, so advance moves whole months. */
function yearStep(years: number) {
  return {
    size: years * 12 * 30 * day,
    next: (time: number) => {
      const date = new Date(time);
      const year =
        date.getUTCFullYear() +
        (Date.UTC(date.getUTCFullYear(), 0, 1) < time ? 1 : 0);
      return Date.UTC(Math.ceil(year / years) * years, 0, 1);
    },
  };
}

function advance(time: number, size: number) {
  if (size < 28 * day) return time + size;
  const date = new Date(time);
  return Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth() + Math.round(size / (30 * day)),
    1
  );
}

/** Dates across `width` pixels, at the roundest step whose labels fit, as on
 * every time axis: hours, days, weeks, months, or years. */
export function dateTicks(
  domain: readonly [number, number],
  width: number,
  measure: ChartTextMeasure
) {
  return timeAxisTicks(
    domain,
    { left: 0, right: width, top: 0, bottom: 0 },
    measure,
    0,
    null
  ).map(tick => ({
    position: tick.x,
    time: Math.round(domain[0] + (tick.x / width) * (domain[1] - domain[0])),
    label: tick.label,
  }));
}

function timeAxisTicks(
  domain: readonly [number, number],
  plot: PlotRect,
  measure: ChartTextMeasure,
  interval: number,
  xLabel: ChartData<unknown>['xLabel']
): Omit<XTick, 'labelX'>[] {
  const [low, high] = domain;
  const width = plot.right - plot.left;
  for (const step of timeSteps) {
    // Month and year steps are nominal 30-day months: a year of data spans 365 days.
    if (step.size < interval * 0.95) continue;
    const times: number[] = [];
    for (
      let time = step.next(low);
      time <= high && times.length < 400;
      time = advance(time, step.size)
    )
      times.push(time);
    if (times.length === 0) continue;
    const labels = xLabel ? times.map(xLabel) : labelTimes(times, step.size);
    // Neighbors share the space between them, so one wide label, such as a
    // tick naming its year, does not push every tick apart.
    const widths = labels.map(label => measure(label));
    const crowded = Math.max(
      0,
      ...widths
        .slice(1)
        .map((width, index) => (width + (widths[index] ?? 0)) / 2)
    );
    const spacing = (step.size / (high - low)) * width;
    if (spacing < crowded + 16 && step !== timeSteps.at(-1)) continue;
    // One tick cannot show a range: name where it starts and ends instead.
    if (times.length < 2) return rangeEnds(low, high, plot, interval, xLabel);
    return times.map((time, index) => ({
      x: plot.left + ((time - low) / (high - low)) * width,
      label: labels[index] ?? '',
    }));
  }
  return [];
}

/** The first and last time in view, labeled at the data's own precision. */
function rangeEnds(
  low: number,
  high: number,
  plot: PlotRect,
  interval: number,
  xLabel: ChartData<unknown>['xLabel']
): Omit<XTick, 'labelX'>[] {
  // Across days, name the days inside the range, not a bar's padded edge.
  const daily = high - low >= day;
  const ends = daily
    ? [Math.ceil(low / day) * day, Math.floor(high / day) * day]
    : [low, high];
  const labels = xLabel
    ? ends.map(xLabel)
    : labelTimes(ends, daily ? day : interval);
  // A range inside one day or bucket names it once, at the start.
  if (labels[0] === labels[1])
    return [{ x: plot.left, label: labels[0] ?? '' }];
  return [
    { x: plot.left, label: labels[0] ?? '' },
    { x: plot.right, label: labels[1] ?? '' },
  ];
}

/** "Nov 10", "Nov 17", "Dec 1"; months name their year first and where it
 * changes, as do days spanning years; times of day name the date only where it
 * changes. */
function labelTimes(times: readonly number[], size: number): string[] {
  const spansYears =
    new Date(times[0] ?? 0).getUTCFullYear() !==
    new Date(times.at(-1) ?? 0).getUTCFullYear();
  return times.map((time, index) => {
    const date = new Date(time);
    const previous = index > 0 ? new Date(times[index - 1] ?? 0) : null;
    const newYear =
      !previous || previous.getUTCFullYear() !== date.getUTCFullYear();
    if (size >= 360 * day) return String(date.getUTCFullYear());
    if (size >= 28 * day) {
      const month = formatUtc(time, { month: 'short' });
      return newYear ? `${month} ${date.getUTCFullYear()}` : month;
    }
    if (size >= day)
      return formatUtc(time, {
        month: 'short',
        day: 'numeric',
        ...(spansYears && newYear ? { year: 'numeric' as const } : {}),
      });
    const clock = formatUtc(time, {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    // A tick at midnight names its day, the first one too.
    return time % day === 0
      ? formatUtc(time, { month: 'short', day: 'numeric' })
      : clock;
  });
}

/** The exact x label in tooltips: a date for day-aligned samples, else date and
 * time to the precision samples carry. Authored labels name only categories and
 * numbers, since a time tick label omits the context a reading needs. */
export function sampleLabel<Row>(data: ChartData<Row>, index: number): string {
  const key = data.keys[index];
  if (key == null) return '';
  if (data.xLabel && data.scale !== 'time') return data.xLabel(key);
  if (typeof key === 'string') return key;
  if (data.scale === 'linear') return formatNumber(key);
  return exactTimeLabel(key, data.interval % day === 0 && key % day === 0);
}

/** A time as a reading gives it, in UTC: the date alone for a whole day, else
 * the date and the time to the precision the value carries. */
export function exactTimeLabel(time: number, wholeDay: boolean): string {
  if (wholeDay)
    return formatUtc(time, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  return formatUtc(time, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    ...(time % minute !== 0 ? { second: '2-digit' as const } : {}),
    ...(time % 1000 !== 0 ? { fractionalSecondDigits: 3 as const } : {}),
  });
}
