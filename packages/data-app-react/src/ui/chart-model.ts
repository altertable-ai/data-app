import {
  formatMetric,
  formatNumber,
  parseDateTime,
  type MetricFormat,
} from '@altertable/data-app/format';
import { dateTimeFormat } from '@altertable/data-app/internal';

import { axisValueFormatter } from './chart-value-format.ts';
import { chartPaletteColor } from './chartColor.ts';
import { tickStep } from './time-interval.ts';

/** How a chart formats values: a metric format, or a function for other units. */
export type ChartValueFormat = MetricFormat | ((value: number) => string);

/** A value label drawn on the plot: the lowest, highest, or latest value. */
export type ChartCallout = 'min' | 'max' | 'last';

type ChartSeriesBase<Row> = {
  /** Stable across renders and charts: links highlight series with the same ID. */
  id: string;
  label: string;
  /** Names the quantity in readings, such as `requests` in "Monday: 12 requests". Axes omit it. */
  unit?: string;
  /** Missing values return null and break the line instead of reading as zero. */
  value: (row: Row) => number | null | undefined;
  /** Defaults to the palette slot of the series' position. */
  color?: string;
  /** Draws the series against a second value axis at the end of the plot. */
  axis?: 'start' | 'end';
  /** Formats this series' values when they differ from the chart's, such as on the end axis. */
  valueFormat?: ChartValueFormat;
  /** Labels these values on the plot. */
  callouts?: readonly ChartCallout[];
};

type ComparableSeries<Row> = {
  /** The same measure in the comparison period, aligned to this row. Drawn dashed, with the change in the tooltip. */
  previous?: (row: Row) => number | null | undefined;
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
    | ({ mark: 'area' | 'bar' } & (ComparableSeries<Row> | StackedSeries))
  );

type ChartMark = 'line' | 'area' | 'bar';

/** What every chart row maps to on the horizontal axis: a time, or a category name. */
export type ChartXValue = Date | string;

export type ChartInput<Row> = {
  rows: readonly Row[];
  x: (row: Row) => ChartXValue;
  series: readonly ChartSeries<Row>[];
  valueFormat?: ChartValueFormat;
};

export type SeriesData = {
  id: string;
  label: string;
  mark: ChartMark;
  color: string;
  axis: 'start' | 'end';
  stack: string | null;
  callouts: readonly ChartCallout[];
  format: (value: number) => string;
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
};

/** Rows parsed once into plain columns: everything else derives from this. */
export type ChartData<Row> = {
  scale: 'time' | 'category';
  /** Sample order is the time order on time charts and the row order otherwise. */
  rows: readonly Row[];
  /** Epoch milliseconds on time charts, category names otherwise. */
  keys: readonly (number | string)[];
  /** Smallest gap between samples in milliseconds; a day for one sample. */
  interval: number;
  series: readonly SeriesData[];
  /** Rows skipped because their x value is unusable or repeated. */
  skipped: number;
};

const day = 86_400_000;
const calendarDate = /^\d{4}-\d{2}-\d{2}$/;

function toTime(value: ChartXValue): number | null {
  if (value instanceof Date) {
    const time = value.getTime();
    return Number.isFinite(time) ? time : null;
  }
  if (calendarDate.test(value))
    return parseDateTime(`${value}T00:00:00Z`)?.getTime() ?? null;
  return /^\d{4}-\d{2}-\d{2}T/.test(value)
    ? (parseDateTime(value)?.getTime() ?? null)
    : null;
}

function formatterFor(
  format: ChartValueFormat | undefined
): (value: number) => string {
  if (typeof format === 'function') return format;
  if (format) return value => formatMetric(value, format);
  return value => formatNumber(value);
}

function toNumber(value: number | null | undefined) {
  return typeof value === 'number' && Number.isFinite(value) ? value : NaN;
}

/** Parse rows into columns in one pass per series. Times sort ascending;
 * categories keep the order the rows give. */
export function buildChartData<Row>(input: ChartInput<Row>): ChartData<Row> {
  const xs = input.rows.map(input.x);
  const times = xs.map(toTime);
  const scale =
    xs.length > 0 && times.every(time => time != null) ? 'time' : 'category';
  const seen = new Set<number | string>();
  const order: number[] = [];
  for (let index = 0; index < xs.length; index++) {
    const value = xs[index];
    const key =
      scale === 'time'
        ? times[index]
        : typeof value === 'string'
          ? value
          : null;
    if (key == null || key === '' || seen.has(key)) continue;
    seen.add(key);
    order.push(index);
  }
  if (scale === 'time') order.sort((a, b) => (times[a] ?? 0) - (times[b] ?? 0));
  const rows = order.map(index => input.rows[index] as Row);
  const keys = order.map(index =>
    scale === 'time' ? (times[index] ?? 0) : String(xs[index])
  );
  let interval = Infinity;
  if (scale === 'time')
    for (let index = 1; index < keys.length; index++)
      interval = Math.min(
        interval,
        (keys[index] as number) - (keys[index - 1] as number)
      );
  if (!Number.isFinite(interval)) interval = day;

  const chartFormat = formatterFor(input.valueFormat);
  const stacks = new Map<string, { up: Float64Array; down: Float64Array }>();
  const series = input.series.map((spec, position): SeriesData => {
    const mark = spec.mark ?? 'line';
    const axis = spec.axis ?? 'start';
    const values = new Float64Array(rows.length);
    const previousValue = spec.previous;
    const previous =
      typeof previousValue === 'function'
        ? new Float64Array(rows.length)
        : null;
    const base = new Float64Array(rows.length);
    const top = new Float64Array(rows.length);
    const format =
      spec.valueFormat === undefined
        ? chartFormat
        : formatterFor(spec.valueFormat);
    const stackKey =
      spec.stack == null ? null : `${axis}:${mark}:${spec.stack}`;
    let stack = stackKey == null ? undefined : stacks.get(stackKey);
    if (stackKey != null && !stack) {
      stack = {
        up: new Float64Array(rows.length),
        down: new Float64Array(rows.length),
      };
      stacks.set(stackKey, stack);
    }
    for (let index = 0; index < rows.length; index++) {
      const row = rows[index] as Row;
      const value = toNumber(spec.value(row));
      values[index] = value;
      if (previous && typeof previousValue === 'function')
        previous[index] = toNumber(previousValue(row));
      if (stack && Number.isFinite(value)) {
        const side = value >= 0 ? stack.up : stack.down;
        base[index] = side[index] ?? 0;
        side[index] = (side[index] ?? 0) + value;
        top[index] = side[index] ?? 0;
      } else {
        base[index] = 0;
        top[index] = value;
      }
    }
    return {
      id: spec.id,
      label: spec.label,
      mark,
      axis,
      stack: stackKey,
      color: spec.color ?? chartPaletteColor(position),
      callouts: spec.callouts ?? [],
      axisFormat: spec.valueFormat ?? input.valueFormat,
      format,
      read: spec.unit ? value => `${format(value)} ${spec.unit}` : format,
      values,
      previous,
      base,
      top,
    };
  });
  return {
    scale,
    rows,
    keys,
    interval,
    series,
    skipped: input.rows.length - rows.length,
  };
}

/** Nice evenly spaced ticks that cover [min, max]. */
function valueTicks(min: number, max: number, count: number) {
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
    ticks.push(Math.round(tick * precision) / precision);
  return { domain: [start, end] as const, ticks };
}

export type ChartSize = { width: number; height: number };

export type ChartView = {
  /** Series the reader turned off in the legend. */
  hidden: ReadonlySet<string>;
  /** Visible time window in epoch milliseconds, or null for all samples. */
  zoom: readonly [number, number] | null;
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
  area: string | null;
  bars: string | null;
  previous: string | null;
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
  const shown = data.series.filter(series => !view.hidden.has(series.id));
  const hasBars = shown.some(series => series.mark === 'bar');
  const count = data.keys.length;

  let start = 0;
  let end = count;
  let domain: readonly [number, number] | null = null;
  if (data.scale === 'time' && count > 0) {
    const first = data.keys[0] as number;
    const last = data.keys[count - 1] as number;
    const pad = hasBars ? data.interval / 2 : 0;
    domain = view.zoom ?? [first - pad, last + pad];
    if (domain[0] === domain[1])
      domain = [domain[0] - day / 2, domain[1] + day / 2];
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
  const plot: PlotRect = {
    left: startAxis?.width ?? 8,
    right: size.width - (endAxis?.width ?? 16),
    top,
    bottom: size.height - bottom,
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
    const isShown = !view.hidden.has(series.id);
    return {
      series,
      y,
      previousY,
      line:
        isShown && series.mark !== 'bar'
          ? linePath(x, y, start, end, plotWidth)
          : null,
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
      previous:
        isShown && previousY
          ? linePath(x, previousY, start, end, plotWidth)
          : null,
    };
  });

  // Bars side by side share each band; a stack takes one slot.
  const slots: string[] = [];
  for (const shape of shapes) {
    const { series } = shape;
    if (series.mark !== 'bar' || view.hidden.has(series.id)) continue;
    const slot = series.stack ?? series.id;
    if (!slots.includes(slot)) slots.push(slot);
  }
  const barGap = band > 6 ? Math.min(band * 0.25, 12) : 0;
  const slotWidth = Math.max(1, (band - barGap) / Math.max(1, slots.length));
  for (const shape of shapes) {
    const { series } = shape;
    if (series.mark !== 'bar' || view.hidden.has(series.id)) continue;
    const axis = series.axis === 'end' ? endAxis : startAxis;
    const toY = axis?.toY ?? (() => plot.bottom);
    const slot = slots.indexOf(series.stack ?? series.id);
    const offset = -band / 2 + barGap / 2 + slot * slotWidth;
    const inner = slots.length > 1 && slotWidth > 4 ? 1 : 0;
    let path = '';
    for (let index = start; index < end; index++) {
      const value = series.values[index] ?? NaN;
      if (!Number.isFinite(value) || value === 0) continue;
      const left = (x[index] ?? 0) + offset + inner / 2;
      const width = slotWidth - inner;
      const y0 = toY(series.base[index] ?? 0);
      const y1 = toY(series.top[index] ?? 0);
      // Only the outer end of a bar is rounded; stacked segments meet flat.
      const isOuter =
        series.stack == null ||
        isOuterSegment(shapes, series, index, view.hidden);
      path += barPath(
        left,
        width,
        y0,
        y1,
        isOuter ? Math.min(4, width / 3) : 0
      );
    }
    shape.bars = path;
  }

  const xTicks = fitTickLabels(
    data.scale === 'time' && domain
      ? timeAxisTicks(domain, plot, measure, data.interval)
      : categoryTicks(data.keys as readonly string[], x, band, measure),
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
      hidden.has(candidate.id)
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
function monotonePath(points: readonly Point[]): string {
  const count = points.length;
  const first = points[0];
  if (!first) return '';
  if (count === 1) return `M${first[0] - 1},${first[1]}h2`;
  if (count === 2 || count > 4000)
    return `M${points.map(point => `${point[0]},${point[1]}`).join('L')}`;
  const slopes = new Float64Array(count);
  const secants = new Float64Array(count - 1);
  for (let index = 0; index < count - 1; index++) {
    const a = points[index] as Point;
    const b = points[index + 1] as Point;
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
    const a = points[index] as Point;
    const b = points[index + 1] as Point;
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

function categoryTicks(
  keys: readonly string[],
  x: Float64Array,
  band: number,
  measure: ChartTextMeasure
): Omit<XTick, 'labelX'>[] {
  const widest = keys.reduce((max, key) => Math.max(max, measure(key)), 0);
  const stride = Math.max(1, Math.ceil((Math.min(widest, 120) + 12) / band));
  const ticks: Omit<XTick, 'labelX'>[] = [];
  for (let index = 0; index < keys.length; index += stride)
    ticks.push({ x: x[index] ?? 0, label: keys[index] ?? '' });
  return ticks;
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
  monthStep(12),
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

function advance(time: number, size: number) {
  if (size < 28 * day) return time + size;
  const date = new Date(time);
  return Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth() + Math.round(size / (30 * day)),
    1
  );
}

function timeAxisTicks(
  domain: readonly [number, number],
  plot: PlotRect,
  measure: ChartTextMeasure,
  interval: number
): Omit<XTick, 'labelX'>[] {
  const [low, high] = domain;
  const width = plot.right - plot.left;
  for (const step of timeSteps) {
    if (step.size < interval) continue;
    const times: number[] = [];
    for (
      let time = step.next(low);
      time <= high && times.length < 400;
      time = advance(time, step.size)
    )
      times.push(time);
    if (times.length === 0) continue;
    const labels = labelTimes(times, step.size);
    const widest = Math.max(...labels.map(measure));
    const spacing = (step.size / (high - low)) * width;
    if (spacing < widest + 16 && step !== timeSteps.at(-1)) continue;
    return times.map((time, index) => ({
      x: plot.left + ((time - low) / (high - low)) * width,
      label: labels[index] ?? '',
    }));
  }
  return [];
}

/** "Nov 10", "Nov 17", "Dec 1"; times of day name the date only where it changes. */
function labelTimes(times: readonly number[], size: number): string[] {
  const spansYears =
    new Date(times[0] ?? 0).getUTCFullYear() !==
    new Date(times.at(-1) ?? 0).getUTCFullYear();
  return times.map((time, index) => {
    const date = new Date(time);
    const previous = index > 0 ? new Date(times[index - 1] ?? 0) : null;
    if (size >= 360 * day) return String(date.getUTCFullYear());
    if (size >= 28 * day) {
      const month = formatUtc(time, { month: 'short' });
      return spansYears &&
        (!previous || previous.getUTCFullYear() !== date.getUTCFullYear())
        ? `${month} ${date.getUTCFullYear()}`
        : month;
    }
    if (size >= day) return formatUtc(time, { month: 'short', day: 'numeric' });
    const clock = formatUtc(time, {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    const newDay =
      !previous || Math.floor(time / day) !== Math.floor(+previous / day);
    return newDay && index > 0
      ? formatUtc(time, { month: 'short', day: 'numeric' })
      : clock;
  });
}

/** The exact x label in tooltips: a date for day-aligned samples, else date and time. */
export function sampleLabel<Row>(data: ChartData<Row>, index: number): string {
  const key = data.keys[index];
  if (typeof key === 'string') return key;
  if (key == null) return '';
  const dayAligned = data.interval % day === 0 && key % day === 0;
  if (dayAligned)
    return formatUtc(key, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  return formatUtc(key, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    ...(key % minute !== 0 ? { second: '2-digit' as const } : {}),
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
