import {
  formatMetric,
  formatNumber,
  parseDateTime,
  type MetricFormat,
} from '@altertable/data-app/format';
import { dateTimeFormat } from '@altertable/data-app/format';

import { withUnit, type ChartUnit } from './chart-unit.ts';
import { axisValueFormatter, compactValue } from './chart-value-format.ts';
import { chartPaletteColor } from './chartColor.ts';
import { fieldReader, type RowField } from './row-field.ts';
import { tickStep } from './tick-step.ts';
import { fromZoneClock, toZoneClock, toZoneDayClock } from './time-zone.ts';

/** How a chart formats values: a metric format, or a function for other units. */
export type ChartValueFormat = MetricFormat | ((value: number) => string);

/** A value label drawn on the plot: the lowest, highest, or latest value. */
export type ChartCallout = 'min' | 'max' | 'last';

type ChartSeriesBase<Row> = {
  /** Stable across renders and charts: links highlight series with the same ID. */
  id: string;
  label: string;
  /** Names the quantity in readings, such as `requests` in "Monday: 12 requests",
   * or `{ one: 'request', other: 'requests' }`. Axes omit it. */
  unit?: ChartUnit;
  /** A numeric field, or a function. Missing values are null and break the line
   * instead of reading as zero. */
  value: RowField<Row, number | null | undefined>;
  /** Defaults to the palette slot of the series' position. */
  color?: string;
  /** Draws the series against a second value axis at the end of the plot. */
  axis?: 'start' | 'end';
  /** Formats this series' values when they differ from the chart's, such as on the end axis. */
  valueFormat?: ChartValueFormat;
  /** Labels these values on the plot. */
  callouts?: readonly ChartCallout[];
  /** A second line under the value in readings, such as "120 of 400 users". */
  detail?: RowField<Row, string | null | undefined>;
  /** Samples still accumulating, such as the current week: lines turn dashed and bars hatched. */
  partial?: RowField<Row, boolean>;
  /** The ID of the series this one belongs to: it has no legend entry of its own,
   * and hides and highlights with its owner, like a funnel's drop-off portion. */
  partOf?: string;
};

type ComparableSeries<Row> = {
  /** The same measure in the comparison period, aligned to this row. Drawn dashed, with the change in the tooltip. */
  previous?: RowField<Row, number | null | undefined>;
  stack?: undefined;
};

type StackedSeries = {
  /** Series with the same stack ID add up. */
  stack: string;
  /** Compare unstacked series only: a dashed outline cannot follow a stacked segment. */
  previous?: never;
};

/** One measure, read from each row and drawn as a line, filled area, or bars. */
export type ChartSeries<Row> = ChartSeriesBase<Row> &
  (
    | ({ mark?: 'line' } & ComparableSeries<Row>)
    | ({
        mark: 'area' | 'bar';
        /** Fills with diagonal stripes, for a remainder or lost portion. */
        hatched?: boolean;
      } & (ComparableSeries<Row> | StackedSeries))
  );

export type ChartMark = 'line' | 'area' | 'bar';

/** What every chart row maps to on the horizontal axis: a time, a number such as
 * a period offset, or a category name. ISO date strings read as times. */
export type ChartXValue = Date | number | string;

export type ChartInput<Row> = {
  rows: readonly Row[];
  x: RowField<Row, ChartXValue>;
  /** Labels x values on the axis, and categories and numbers in readings.
   * Times receive a `Date`; their readings keep the full date and time. */
  xFormat?: (value: ChartXValue) => string;
  /** Keeps every x value a category, in row order, even dates and numbers. */
  categorical?: boolean;
  /** The zone whose hours and days a time axis follows. Defaults to UTC. */
  timeZone?: string;
  series: readonly ChartSeries<Row>[];
  valueFormat?: ChartValueFormat;
};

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
  scale: 'time' | 'linear' | 'category';
  /** Sample order is the time order on time charts and the row order otherwise. */
  rows: readonly Row[];
  /** Epoch milliseconds on time charts, numbers on linear charts, category names otherwise. */
  keys: readonly (number | string)[];
  /** Smallest gap between samples: milliseconds on time charts, a day for one
   * sample. Days count 24 hours, even where the zone's clock changes. */
  interval: number;
  timeZone: string;
  /** The author's label for a key, or null to label keys automatically. */
  xLabel: ((key: number | string) => string) | null;
  series: readonly SeriesData[];
  /** Rows skipped because their x value is unusable or repeated. */
  skipped: number;
};

const day = 86_400_000;
const calendarDate = /^\d{4}-\d{2}-\d{2}$/;

/** A calendar date starts at midnight in the chart's zone. */
function toTime(value: ChartXValue, timeZone: string): number | null {
  if (typeof value === 'number') return null;
  if (value instanceof Date) {
    const time = value.getTime();
    return Number.isFinite(time) ? time : null;
  }
  if (calendarDate.test(value)) {
    const midnight = parseDateTime(`${value}T00:00:00Z`);
    return midnight && fromZoneClock(midnight.getTime(), timeZone);
  }
  return /^\d{4}-\d{2}-\d{2}T/.test(value)
    ? (parseDateTime(value)?.getTime() ?? null)
    : null;
}

export function formatterFor(
  format: ChartValueFormat | undefined
): (value: number) => string {
  if (typeof format === 'function') return format;
  if (format) return value => formatMetric(value, format);
  return value => formatNumber(value);
}

/** Compact thousands and up, so plot labels stay short; functions own their text. */
export function shortFormatterFor(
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

function categoryOf(value: ChartXValue) {
  return value instanceof Date ? value.toISOString() : String(value);
}

/** Parse rows into columns in one pass per series. Times sort ascending;
 * categories keep the order the rows give. */
export function buildChartData<Row>(input: ChartInput<Row>): ChartData<Row> {
  const { timeZone = 'UTC' } = input;
  const x = fieldReader(input.x);
  const xs = input.categorical
    ? input.rows.map(row => categoryOf(x(row)))
    : input.rows.map(row => x(row));
  const scale: ChartData<Row>['scale'] = input.categorical
    ? 'category'
    : xs.length > 0 && xs.every(value => typeof value === 'number')
      ? 'linear'
      : xs.length > 0 && xs.every(value => toTime(value, timeZone) != null)
        ? 'time'
        : 'category';
  const times: (number | null)[] =
    scale === 'linear'
      ? xs.map(value =>
          typeof value === 'number' && Number.isFinite(value) ? value : null
        )
      : scale === 'time'
        ? xs.map(value => toTime(value, timeZone))
        : [];
  const seen = new Set<number | string>();
  const order: number[] = [];
  for (let index = 0; index < xs.length; index++) {
    const value = xs[index];
    const key =
      scale !== 'category'
        ? times[index]
        : typeof value === 'string'
          ? value
          : null;
    if (key == null || key === '' || seen.has(key)) continue;
    seen.add(key);
    order.push(index);
  }
  if (scale !== 'category')
    order.sort((a, b) => (times[a] ?? 0) - (times[b] ?? 0));
  const rows = order.map(index => input.rows[index] as Row);
  const keys = order.map(index =>
    scale !== 'category' ? (times[index] ?? 0) : String(xs[index])
  );
  let interval = Infinity;
  if (scale !== 'category') {
    const places = (keys as readonly number[]).map(key =>
      scale === 'time' ? toZoneDayClock(key, timeZone) : key
    );
    for (let index = 1; index < places.length; index++) {
      const gap = (places[index] ?? NaN) - (places[index - 1] ?? NaN);
      // The hour that a clock repeats as it turns back leaves no gap.
      if (gap > 0) interval = Math.min(interval, gap);
    }
  }
  if (!Number.isFinite(interval)) interval = scale === 'time' ? day : 1;
  const { xFormat } = input;
  const xLabel = xFormat
    ? (key: number | string) =>
        xFormat(scale === 'time' ? new Date(key as number) : key)
    : null;

  const chartFormat = formatterFor(input.valueFormat);
  const series = input.series.map((spec, position): SeriesData => {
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
    const details = detail ? rows.map(row => detail(row) || null) : null;
    const isPartial = spec.partial && fieldReader(spec.partial);
    const partialFlags = isPartial
      ? Uint8Array.from(rows, row => (isPartial(row) ? 1 : 0))
      : null;
    for (let index = 0; index < rows.length; index++) {
      const row = rows[index] as Row;
      const value = toNumber(readValue(row));
      values[index] = value;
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
      color: spec.color ?? chartPaletteColor(position),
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
    keys,
    interval,
    timeZone,
    xLabel,
    series: stackSeries(series, noneHidden),
    skipped: input.rows.length - rows.length,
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

export type ChartSize = { width: number; height: number };

export type ChartView = {
  /** Series the reader turned off in the legend. */
  hidden: ReadonlySet<string>;
  /** Visible time window in epoch milliseconds, or null for all samples. */
  zoom: readonly [number, number] | null;
  /** Rounding of each bar's outer end, in pixels. */
  barRadius: number;
};

type ValueAxis = {
  side: 'start' | 'end';
  ticks: readonly number[];
  labels: readonly string[];
  toY: (value: number) => number;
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
  /** Pixel y of each sample's top, NaN where missing. */
  y: Float64Array;
  previousY: Float64Array | null;
};

/** Everything the plot draws, for one data, size, and view. */
export type ChartLayout = {
  plot: PlotRect;
  /** Pixel x of each sample's center. */
  x: Float64Array;
  /** Samples drawn, inclusive start and exclusive end. */
  start: number;
  end: number;
  axes: readonly ValueAxis[];
  xTicks: readonly XTick[];
  shapes: readonly SeriesShape[];
  /** Band width on category charts and bar charts; 0 otherwise. */
  band: number;
  /** How comparisons draw: as bars beside bars, as dashed lines, or not at all. */
  comparison: 'pairs' | 'line' | null;
  /** Maps a time or linear key to pixels; null on category charts. */
  timeToX: ((time: number) => number) | null;
  xToTime: ((x: number) => number) | null;
};

export type ChartTextMeasure = (text: string) => number;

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

  let start = 0;
  let end = count;
  let domain: readonly [number, number] | null = null;
  if (data.scale !== 'category' && count > 0) {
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

  const top = 28;
  const bottom = 28;
  const tickCount = Math.max(2, Math.round((size.height - top - bottom) / 56));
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
        ? ticks.map(format)
        : ticks.map(axisValueFormatter(ticks, format));
    const width = Math.ceil(Math.max(...labels.map(measure))) + 12;
    axes.push({ side, ticks, labels, width, toY: () => 0 });
  }

  const startAxis = axes.find(axis => axis.side === 'start');
  const endAxis = axes.find(axis => axis.side === 'end');
  // A chart measured before layout, or in a hidden panel, has no room: its
  // plot collapses to a line instead of turning inside out.
  const left = startAxis?.width ?? 8;
  const plot: PlotRect = {
    left,
    right: Math.max(left, size.width - (endAxis?.width ?? 16)),
    top,
    bottom: Math.max(top, size.height - bottom),
  };
  const plotWidth = Math.max(1, plot.right - plot.left);
  const plotHeight = Math.max(1, plot.bottom - plot.top);
  for (const axis of axes) {
    const low = axis.ticks[0] ?? 0;
    const high = axis.ticks.at(-1) ?? 1;
    const span = high - low || 1;
    axis.toY = value => plot.bottom - ((value - low) / span) * plotHeight;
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
    band = plotWidth / Math.max(1, count);
    for (let index = 0; index < count; index++)
      x[index] = plot.left + band * (index + 0.5);
  }

  const shapes = data.series.map(series => {
    const axis = series.axis === 'end' ? endAxis : startAxis;
    const toY = axis?.toY ?? (() => plot.bottom);
    const y = new Float64Array(count);
    for (let index = 0; index < count; index++)
      y[index] = toY(series.top[index] ?? NaN);
    const previousY = series.previous
      ? Float64Array.from(series.previous, toY)
      : null;
    const isShown = isSeriesShown(series, view.hidden);
    const { solid, partial } = splitPartial(y, series.partial);
    return {
      series,
      y,
      previousY,
      line:
        isShown && series.mark !== 'bar'
          ? linePath(x, solid, start, end, plotWidth)
          : null,
      partialLine:
        isShown && series.mark !== 'bar' && partial
          ? linePath(x, partial, start, end, plotWidth)
          : null,
      partialBars: null as string | null,
      area:
        isShown && series.mark === 'area'
          ? areaPath(
              x,
              y,
              Float64Array.from(series.base, toY),
              start,
              end,
              plotWidth
            )
          : null,
      bars: null as string | null,
      // Bars pair with a comparison bar, or fall back to a dashed line, below.
      previousBars: null as string | null,
      previous:
        isShown && previousY && series.mark !== 'bar'
          ? linePath(x, previousY, start, end, plotWidth)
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
  const barGap = band > 6 ? Math.min(band * 0.25, 12) : 0;
  const slotWidth = Math.max(1, (band - barGap) / Math.max(1, slots.length));
  for (const shape of shapes) {
    const { series } = shape;
    if (series.mark !== 'bar' || !isSeriesShown(series, view.hidden)) continue;
    const axis = series.axis === 'end' ? endAxis : startAxis;
    const toY = axis?.toY ?? (() => plot.bottom);
    const slot = slots.indexOf(series.stack ?? series.id);
    const offset = -band / 2 + barGap / 2 + slot * slotWidth;
    const inner = slots.length > 1 && slotWidth > 4 ? 1 : 0;
    let path = '';
    let partialPath = '';
    let pairedPath = '';
    const radius = Math.max(0, Math.min(view.barRadius, slotWidth / 2));
    const slotInner = slotWidth - inner;
    // A comparison bar stands beside each bar, on its left, while both stay
    // legible; stacked or narrow bars compare against a dashed line instead.
    const paired =
      shape.previousY !== null && series.stack == null && slotInner >= 12;
    const previousWidth = paired ? Math.round(slotInner * 0.38) : 0;
    const pairGap = paired ? (slotInner >= 24 ? 2 : 1) : 0;
    const previousRadius = Math.min(radius, previousWidth / 2);
    for (let index = start; index < end; index++) {
      const slotLeft = (x[index] ?? 0) + offset + inner / 2;
      const left = slotLeft + previousWidth + pairGap;
      const width = slotInner - previousWidth - pairGap;
      const value = series.values[index] ?? NaN;
      const drawn = Number.isFinite(value) && value !== 0;
      const y0 = toY(series.base[index] ?? 0);
      const y1 = drawn ? toY(series.top[index] ?? 0) : y0;
      const before = shape.previousY?.[index] ?? NaN;
      if (paired && Number.isFinite(before) && Math.abs(before - y0) > 0.5)
        pairedPath += barPath(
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
      const bar = barPath(left, width, y0, y1, isOuter ? radius : 0);
      if (series.partial?.[index]) partialPath += bar;
      else path += bar;
    }
    shape.bars = path;
    shape.partialBars = partialPath || null;
    shape.previousBars = pairedPath || null;
    if (shape.previousY && !paired)
      shape.previous = linePath(x, shape.previousY, start, end, plotWidth);
  }
  const compared = shapes.filter(
    shape => shape.previousY && isSeriesShown(shape.series, view.hidden)
  );

  const xTicks = fitTickLabels(
    data.scale === 'time' && domain
      ? timeAxisTicks(domain, plot, measure, data)
      : sampleTicks(data, x, start, end, measure),
    size.width,
    measure
  );

  return {
    plot,
    x,
    start,
    end,
    axes,
    xTicks,
    shapes,
    band,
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

function lowerBound(values: readonly number[], target: number) {
  let low = 0;
  let high = values.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if ((values[middle] ?? 0) < target) low = middle + 1;
    else high = middle;
  }
  return low;
}

function upperBound(values: readonly number[], target: number) {
  let low = 0;
  let high = values.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if ((values[middle] ?? 0) <= target) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** The sample nearest a pixel x, or undefined without samples in view. */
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

/** Monotone cubic path through finite samples; gaps break the line.
 * Dense series keep each pixel column's first, lowest, highest, and last
 * sample, so the shape stays exact while the path stays small. */
function linePath(
  x: Float64Array,
  y: Float64Array,
  start: number,
  end: number,
  plotWidth: number
): string {
  const runs = finiteRuns(x, y, start, end, plotWidth);
  let path = '';
  for (const run of runs) path += monotonePath(run);
  return path;
}

function areaPath(
  x: Float64Array,
  y: Float64Array,
  base: Float64Array,
  start: number,
  end: number,
  plotWidth: number
): string {
  let path = '';
  for (const run of finiteRuns(x, y, start, end, plotWidth)) {
    const first = run[0];
    const last = run.at(-1);
    if (!first || !last) continue;
    path += monotonePath(run);
    // Unstacked areas have a flat base; stacked ones follow the series below.
    const floor: [number, number][] = [];
    for (let index = run.length - 1; index >= 0; index--) {
      const point = run[index];
      if (point) floor.push([point[0], base[point[2]] ?? 0]);
    }
    path += `L${floor.map(([px, py]) => `${px},${py}`).join('L')}Z`;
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

/** Fritsch–Carlson monotone cubic interpolation: smooth, without overshooting the data. */
export function monotonePath(
  points: readonly (readonly [x: number, y: number, ...rest: number[]])[]
): string {
  const count = points.length;
  const first = points[0];
  if (!first) return '';
  if (count === 1) return `M${first[0] - 1},${first[1]}h2`;
  if (count === 2 || count > 4000)
    return `M${points.map(point => `${point[0]},${point[1]}`).join('L')}`;
  const slopes = new Float64Array(count);
  const secants = new Float64Array(count - 1);
  for (let index = 0; index < count - 1; index++) {
    const a = points[index] as (typeof points)[number];
    const b = points[index + 1] as (typeof points)[number];
    const dx = b[0] - a[0];
    secants[index] = dx === 0 ? 0 : (b[1] - a[1]) / dx;
  }
  slopes[0] = secants[0] ?? 0;
  slopes[count - 1] = secants[count - 2] ?? 0;
  for (let index = 1; index < count - 1; index++) {
    const left = secants[index - 1] ?? 0;
    const right = secants[index] ?? 0;
    slopes[index] = left * right <= 0 ? 0 : (left + right) / 2;
  }
  for (let index = 0; index < count - 1; index++) {
    const secant = secants[index] ?? 0;
    if (secant === 0) {
      slopes[index] = 0;
      slopes[index + 1] = 0;
      continue;
    }
    const a = (slopes[index] ?? 0) / secant;
    const b = (slopes[index + 1] ?? 0) / secant;
    const length = a * a + b * b;
    if (length > 9) {
      const scale = 3 / Math.sqrt(length);
      slopes[index] = scale * a * secant;
      slopes[index + 1] = scale * b * secant;
    }
  }
  let path = `M${first[0]},${first[1]}`;
  for (let index = 0; index < count - 1; index++) {
    const a = points[index] as (typeof points)[number];
    const b = points[index + 1] as (typeof points)[number];
    const third = (b[0] - a[0]) / 3;
    path +=
      `C${a[0] + third},${a[1] + third * (slopes[index] ?? 0)} ` +
      `${b[0] - third},${b[1] - third * (slopes[index + 1] ?? 0)} ` +
      `${b[0]},${b[1]}`;
  }
  return path;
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

/** Solid samples, and the partial samples with the solid neighbors they join. */
function splitPartial(y: Float64Array, partial: Uint8Array | null) {
  if (!partial) return { solid: y, partial: null };
  const solid = Float64Array.from(y, (value, index) =>
    partial[index] ? NaN : value
  );
  const dashed = Float64Array.from(y, (value, index) =>
    partial[index] || partial[index - 1] || partial[index + 1] ? value : NaN
  );
  return { solid, partial: dashed };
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
  measure: ChartTextMeasure,
  timeZone: string
) {
  return timeAxisTicks(
    domain,
    { left: 0, right: width, top: 0, bottom: 0 },
    measure,
    { interval: 0, xLabel: null, timeZone }
  ).map(tick => ({
    position: tick.x,
    time: Math.round(domain[0] + (tick.x / width) * (domain[1] - domain[0])),
    label: tick.label,
  }));
}

type TimeAxis = Pick<ChartData<unknown>, 'interval' | 'xLabel' | 'timeZone'>;

/** Steps follow the zone's clock, and ticks sit at the instants it shows them. */
function timeAxisTicks(
  domain: readonly [number, number],
  plot: PlotRect,
  measure: ChartTextMeasure,
  axis: TimeAxis
): Omit<XTick, 'labelX'>[] {
  const [low, high] = domain;
  const { interval, xLabel, timeZone } = axis;
  const lastClock = toZoneClock(high, timeZone);
  const width = plot.right - plot.left;
  for (const step of timeSteps) {
    // Month and year steps are nominal 30-day months: a year of data spans 365 days.
    if (step.size < interval * 0.95) continue;
    const clocks: number[] = [];
    const times: number[] = [];
    for (
      let clock = step.next(toZoneClock(low, timeZone));
      clock <= lastClock && clocks.length < 400;
      clock = advance(clock, step.size)
    ) {
      const time = fromZoneClock(clock, timeZone);
      // An hour that the clock skips has no place on the axis.
      if (step.size < day && toZoneClock(time, timeZone) !== clock) continue;
      clocks.push(clock);
      times.push(time);
    }
    if (times.length === 0) continue;
    const labels = xLabel ? times.map(xLabel) : labelTimes(clocks, step.size);
    // Neighbors share the space between them, so one wide label, such as a
    // tick naming its year, does not push every tick apart.
    const widths = labels.map(measure);
    const crowded = Math.max(
      0,
      ...widths
        .slice(1)
        .map((width, index) => (width + (widths[index] ?? 0)) / 2)
    );
    const spacing = (step.size / (high - low)) * width;
    if (spacing < crowded + 16 && step !== timeSteps.at(-1)) continue;
    // One tick cannot show a range: name where it starts and ends instead.
    if (times.length < 2) return rangeEnds(low, high, plot, axis);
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
  { interval, xLabel, timeZone }: TimeAxis
): Omit<XTick, 'labelX'>[] {
  // Across days, name the days inside the range, not a bar's padded edge.
  const daily = high - low >= day;
  const [first, last] = [low, high].map(time =>
    toZoneClock(time, timeZone)
  ) as [number, number];
  const ends = daily
    ? [Math.ceil(first / day) * day, Math.floor(last / day) * day]
    : [first, last];
  const labels = xLabel
    ? ends.map(clock => xLabel(fromZoneClock(clock, timeZone)))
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
  const daily = data.interval % day === 0;
  const clock = daily
    ? toZoneDayClock(key, data.timeZone)
    : toZoneClock(key, data.timeZone);
  return clockLabel(clock, daily && clock % day === 0);
}

/** A time as a reading gives it: the date alone for a whole day, else the date
 * and the time to the precision the value carries. */
export function exactTimeLabel(time: number, timeZone: string): string {
  const clock = toZoneDayClock(time, timeZone);
  return clockLabel(clock, clock % day === 0);
}

function clockLabel(time: number, wholeDay: boolean): string {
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

/** Indices of the lowest, highest, and last finite values in view. */
export function calloutSamples(
  values: Float64Array,
  start: number,
  end: number
): Record<ChartCallout, number | undefined> {
  let min: number | undefined;
  let max: number | undefined;
  let last: number | undefined;
  for (let index = start; index < end; index++) {
    const value = values[index] ?? NaN;
    if (!Number.isFinite(value)) continue;
    if (min === undefined || value < (values[min] ?? 0)) min = index;
    if (max === undefined || value > (values[max] ?? 0)) max = index;
    last = index;
  }
  return { min, max, last };
}
