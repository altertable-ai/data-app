import { valueTicks } from './chart-model.ts';
import { invariant } from './invariant.ts';

/** Maps a number to a pixel position. Its domain is widened to round ticks. */
export type LinearScale = ((value: number) => number) & {
  readonly domain: readonly [number, number];
  readonly range: readonly [number, number];
  /** Round values across the domain, for axes and gridlines. */
  readonly ticks: readonly number[];
};

export type LinearScaleOptions = {
  /** The lowest and highest values to fit. Include 0 for bars. */
  domain: readonly [number, number];
  /** The pixel positions of the domain's ends. Reverse it for a vertical axis,
   * as `[height, 0]`, so larger values sit higher. */
  range: readonly [number, number];
  /** About how many ticks to aim for. Defaults to 5. */
  tickCount?: number;
};

/** Numbers to pixels, as every chart's value axis: the domain's ends round
 * out to the nearest tick, so `[3, 97]` becomes `[0, 100]`, `[1, 6]` stays,
 * and `[-0.62, 0.62]` widens to `[-0.8, 0.8]`, still centered on zero. */
export function scaleLinear({
  domain: [min, max],
  range,
  tickCount = 5,
}: LinearScaleOptions): LinearScale {
  invariant(
    Number.isFinite(min) && Number.isFinite(max),
    'scaleLinear needs a finite domain.'
  );
  const { domain, ticks } = valueTicks(
    Math.min(min, max),
    Math.max(min, max),
    tickCount
  );
  const [low, high] = domain;
  const [start, end] = range;
  function scale(value: number) {
    return start + ((value - low) / (high - low)) * (end - start);
  }
  return Object.assign(scale, { domain, range, ticks });
}

/** Maps each key to the start of its band, in the keys' order. */
export type BandScale<Key> = ((key: Key) => number) & {
  readonly keys: readonly Key[];
  readonly range: readonly [number, number];
  /** Each band's length in pixels. */
  readonly bandwidth: number;
  /** From one band's start to the next: the bandwidth plus the gap. */
  readonly step: number;
};

export type BandScaleOptions<Key> = {
  /** The categories, in the order they are drawn. */
  keys: readonly Key[];
  range: readonly [number, number];
  /** The gap between bands, as a share of the step from 0 to 1. Defaults to 0.2. */
  padding?: number;
};

/** Categories to equal bands, as rows, columns, or bars. A key that is not in
 * `keys` maps to NaN. */
export function scaleBand<Key>({
  keys,
  range,
  padding = 0.2,
}: BandScaleOptions<Key>): BandScale<Key> {
  const [start, end] = range;
  const gap = Math.min(Math.max(padding, 0), 0.99);
  // Each band owns one step, with half its gap on either side.
  const step = keys.length === 0 ? 0 : (end - start) / keys.length;
  const bandwidth = Math.abs(step) * (1 - gap);
  const positions = new Map(
    keys.map((key, index) => [
      key,
      // A reversed range still returns each band's lower coordinate.
      start + step * (index + gap / 2) - (step < 0 ? bandwidth : 0),
    ])
  );
  function scale(key: Key) {
    return positions.get(key) ?? NaN;
  }
  return Object.assign(scale, {
    keys,
    range,
    bandwidth,
    step: Math.abs(step),
  });
}

/** Maps a value to a fill color, as a CSS color that follows the theme. */
export type ColorScale = ((value: number) => string) & {
  readonly domain: readonly [number, number];
  readonly midpoint: number | undefined;
  /** How strongly a value is colored, from 0 at the faintest to 1. Text on a
   * fill with an intensity above 0.6 reads in `var(--atbl-surface)`. */
  intensity(value: number): number;
};

export type ColorScaleOptions = {
  /** The lowest and highest values. Values outside take the nearest end. */
  domain: readonly [number, number];
  /** Splits the scale in two around a value, such as 0 for a change: values
   * below it take `belowColor`. */
  midpoint?: number;
  /** The color of the highest values. Defaults to the first chart color. */
  color?: string;
  /** With `midpoint`, the color of the lowest values. Defaults to the fourth chart color. */
  belowColor?: string;
};

/** Values to colors mixed from the subtle background, so every theme reads the same:
 * faint for low values and full for high ones, or two colors either side of
 * a midpoint. Set the result as a style, such as `style={{ fill }}`. */
export function colorScale({
  domain: [min, max],
  midpoint,
  color = 'var(--atbl-chart-1)',
  belowColor = 'var(--atbl-chart-4)',
}: ColorScaleOptions): ColorScale {
  const low = Math.min(min, max);
  const high = Math.max(min, max);
  function position(value: number) {
    const clamped = Math.min(high, Math.max(low, value));
    if (midpoint === undefined)
      return {
        side: 1,
        share: high === low ? 1 : (clamped - low) / (high - low),
      };
    const reach = clamped >= midpoint ? high - midpoint : midpoint - low;
    return {
      side: clamped >= midpoint ? 1 : -1,
      share: reach <= 0 ? 0 : Math.abs(clamped - midpoint) / reach,
    };
  }
  // A sequential scale starts visible; a diverging one fades out at its middle.
  const floor = midpoint === undefined ? 0.1 : 0;
  function intensity(value: number) {
    return floor + (1 - floor) * position(value).share;
  }
  function scale(value: number) {
    const { side } = position(value);
    const percent = Math.round(intensity(value) * 100);
    // Mixed from the subtle background, so a cell at the midpoint still shows.
    return `color-mix(in oklab, ${side > 0 ? color : belowColor} ${percent}%, var(--atbl-subtle))`;
  }
  return Object.assign(scale, {
    domain: [low, high] as const,
    midpoint,
    intensity,
  });
}

/** Maps a time to a pixel position. `<ChartAxis>` labels it with round dates. */
export type TimeScale = ((value: Date | number) => number) & {
  readonly kind: 'time';
  readonly timeZone: string;
  /** The first and last time, in epoch milliseconds. */
  readonly domain: readonly [number, number];
  readonly range: readonly [number, number];
};

export type TimeScaleOptions = {
  /** The first and last time, as dates or epoch milliseconds. */
  domain: readonly [Date | number, Date | number];
  range: readonly [number, number];
  /** The zone whose hours and days its `<ChartAxis>` labels. Defaults to UTC. */
  timeZone?: string;
};

/** Times to pixels, for marks placed in time, such as a timeline. */
export function scaleTime({
  domain,
  range,
  timeZone = 'UTC',
}: TimeScaleOptions): TimeScale {
  const low = Number(domain[0]);
  const high = Number(domain[1]);
  invariant(
    Number.isFinite(low) && Number.isFinite(high) && high > low,
    'scaleTime needs a domain that starts before it ends.'
  );
  const [start, end] = range;
  function scale(value: Date | number) {
    return start + ((Number(value) - low) / (high - low)) * (end - start);
  }
  return Object.assign(scale, {
    kind: 'time' as const,
    timeZone,
    domain: [low, high] as const,
    range,
  });
}
