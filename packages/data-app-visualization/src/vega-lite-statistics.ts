import type { Row } from './vega-lite-data.ts';

export const aggregates = [
  'count',
  'valid',
  'missing',
  'distinct',
  'sum',
  'product',
  'mean',
  'average',
  'variance',
  'variancep',
  'stdev',
  'stdevp',
  'stderr',
  'median',
  'q1',
  'q3',
  'ci0',
  'ci1',
  'min',
  'max',
  'argmin',
  'argmax',
  'values',
] as const;
export type Aggregate = (typeof aggregates)[number];

/** Totals that add up, so their parts can stack. */
export const additive: ReadonlySet<string> = new Set([
  'count',
  'sum',
  'distinct',
  'valid',
  'missing',
]);

/** Reduce rows as Vega does: nulls are missing, and no values give null. */
export function aggregateRows(
  op: Aggregate,
  rows: readonly Row[],
  read: (row: Row) => unknown,
  readNumber: (row: Row) => number | null
): unknown {
  if (op === 'count') return rows.length;
  if (op === 'values') return rows;
  if (op === 'distinct') return new Set(rows.map(row => keyOf(read(row)))).size;
  if (op === 'valid' || op === 'missing') {
    const missing = rows.filter(row => {
      const value = read(row);
      return value === null || value === undefined || value === '';
    }).length;
    return op === 'missing' ? missing : rows.length - missing;
  }
  if (op === 'argmin' || op === 'argmax') {
    let best: { row: Row; value: number } | undefined;
    for (const row of rows) {
      const value = readNumber(row);
      if (value === null) continue;
      if (!best || (op === 'argmin' ? value < best.value : value > best.value))
        best = { row, value };
    }
    return best?.row ?? null;
  }
  const values = rows.map(readNumber).filter(value => value !== null);
  return values.length ? reduce(op, values) : null;
}

function reduce(op: Aggregate, values: readonly number[]): number | null {
  const n = values.length;
  switch (op) {
    case 'sum':
      return sum(values);
    case 'product':
      return values.reduce((product, value) => product * value, 1);
    case 'mean':
    case 'average':
      return mean(values);
    case 'variancep':
      return squares(values) / n;
    case 'stdevp':
      return Math.sqrt(squares(values) / n);
    case 'variance':
      return n > 1 ? squares(values) / (n - 1) : null;
    case 'stdev':
      return n > 1 ? Math.sqrt(squares(values) / (n - 1)) : null;
    case 'stderr':
      return n > 1 ? Math.sqrt(squares(values) / (n * (n - 1))) : null;
    case 'median':
      return quantile(sorted(values), 0.5);
    case 'q1':
      return quantile(sorted(values), 0.25);
    case 'q3':
      return quantile(sorted(values), 0.75);
    case 'ci0':
      return confidence(values)[0];
    case 'ci1':
      return confidence(values)[1];
    case 'min':
      return low(values);
    case 'max':
      return high(values);
    default:
      return null;
  }
}

/** What makes two values the same group. As in Vega, 1 and "1" are. */
export function keyOf(value: unknown): string {
  if (value instanceof Date) return `date:${value.getTime()}`;
  return typeof value === 'object' && value !== null
    ? JSON.stringify(value)
    : `value:${String(value)}`;
}

export function sum(values: readonly number[]) {
  return values.reduce((total, value) => total + value, 0);
}

export function mean(values: readonly number[]) {
  return sum(values) / values.length;
}

export function low(values: readonly number[]) {
  return values.reduce((least, value) => Math.min(least, value), Infinity);
}

export function high(values: readonly number[]) {
  return values.reduce((most, value) => Math.max(most, value), -Infinity);
}

function squares(values: readonly number[]) {
  const middle = mean(values);
  return values.reduce((total, value) => total + (value - middle) ** 2, 0);
}

export function sorted(values: readonly number[]) {
  return values.toSorted((a, b) => a - b);
}

/** A quantile of sorted values, between the two nearest ones. */
export function quantile(values: readonly number[], share: number) {
  const place = (values.length - 1) * share;
  const below = values[Math.floor(place)] ?? NaN;
  const above = values[Math.ceil(place)] ?? below;
  return below + (above - below) * (place - Math.floor(place));
}

/** Repeatable, so a chart does not change on every draw. */
export function randomizer(seed = 1) {
  let state = seed;
  return () => {
    state = (state * 48_271) % 2_147_483_647;
    return state / 2_147_483_647;
  };
}

/** Where the mean lies with 95% confidence, from 1,000 resamples as in Vega. */
function confidence(values: readonly number[]): [number, number] {
  const random = randomizer();
  const means = Array.from({ length: 1000 }, () => {
    let total = 0;
    for (let index = 0; index < values.length; index++)
      total += values[Math.floor(random() * values.length)] ?? 0;
    return total / values.length;
  });
  const order = sorted(means);
  return [quantile(order, 0.025), quantile(order, 0.975)];
}

/** Scott's rule. */
export function defaultBandwidth(values: readonly number[]) {
  const order = sorted(values);
  const q1 = quantile(order, 0.25);
  const deviation =
    values.length > 1 ? Math.sqrt(squares(values) / (values.length - 1)) : 0;
  const spread =
    Math.min(deviation, (quantile(order, 0.75) - q1) / 1.34) ||
    deviation ||
    Math.abs(q1) ||
    1;
  return 1.06 * spread * values.length ** -0.2;
}

/** The kernel density at `x`, or the share of values below it. */
export function density(
  values: readonly number[],
  bandwidth: number,
  cumulative: boolean
) {
  return (x: number) =>
    mean(
      values.map(value => {
        const z = (x - value) / bandwidth;
        return cumulative
          ? normalShare(z)
          : Math.exp(-0.5 * z * z) / (bandwidth * Math.sqrt(2 * Math.PI));
      })
    );
}

/** The normal distribution below `z`, by the Zelen and Severo approximation. */
function normalShare(z: number) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const tail =
    (Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)) *
    t *
    (0.31938153 +
      t *
        (-0.356563782 +
          t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z > 0 ? 1 - tail : tail;
}

export type Point = readonly [x: number, y: number];
export const regressionMethods = [
  'linear',
  'log',
  'exp',
  'pow',
  'quad',
  'poly',
] as const;
type Model = { coef: number[]; predict: (x: number) => number };

/** Fit a trend; undefined with too few points, or values its method forbids. */
export function regression(
  points: readonly Point[],
  method: (typeof regressionMethods)[number],
  order: number
): Model | undefined {
  const degree = method === 'poly' ? order : method === 'quad' ? 2 : 1;
  if (points.length <= degree) return undefined;
  if ((method === 'log' || method === 'pow') && points.some(([x]) => x <= 0))
    return undefined;
  if ((method === 'exp' || method === 'pow') && points.some(([, y]) => y <= 0))
    return undefined;
  switch (method) {
    case 'log': {
      const [a, b] = line(points.map(([x, y]) => [Math.log(x), y]));
      return { coef: [a, b], predict: x => a + b * Math.log(x) };
    }
    case 'pow': {
      const [a, b] = line(points.map(([x, y]) => [Math.log(x), Math.log(y)]));
      const scale = Math.exp(a);
      return { coef: [scale, b], predict: x => scale * x ** b };
    }
    case 'exp': {
      // Weighted by y, as Vega does, so small values do not dominate.
      const [a, b] = line(
        points.map(([x, y]) => [x, Math.log(y)]),
        points.map(([, y]) => y)
      );
      const scale = Math.exp(a);
      return { coef: [scale, b], predict: x => scale * Math.exp(b * x) };
    }
    default:
      return polynomial(points, degree);
  }
}

function line(
  points: readonly Point[],
  weights: readonly number[] = points.map(() => 1)
): [number, number] {
  const total = sum(weights);
  function average(read: (point: Point) => number) {
    return (
      points.reduce(
        (all, point, index) => all + read(point) * (weights[index] ?? 0),
        0
      ) / total
    );
  }
  const [x, y] = [average(point => point[0]), average(point => point[1])];
  const spread = average(point => (point[0] - x) ** 2);
  const slope = spread
    ? average(point => (point[0] - x) * (point[1] - y)) / spread
    : 0;
  return [y - slope * x, slope];
}

function polynomial(points: readonly Point[], degree: number): Model {
  // Centered and scaled, so high powers keep their precision.
  const center = mean(points.map(([x]) => x));
  const spread = high(points.map(([x]) => Math.abs(x - center))) || 1;
  const size = degree + 1;
  const matrix = Array.from({ length: size }, (_, row) => [
    ...Array.from({ length: size }, (__, column) =>
      sum(points.map(([x]) => ((x - center) / spread) ** (row + column)))
    ),
    sum(points.map(([x, y]) => y * ((x - center) / spread) ** row)),
  ]);
  const scaled = solve(matrix);
  function predict(x: number) {
    const u = (x - center) / spread;
    return scaled.reduceRight((total, value) => total * u + value, 0);
  }
  // Expand back to powers of x.
  const coef = Array.from({ length: size }, () => 0);
  for (const [power, value] of scaled.entries()) {
    let choose = 1;
    for (let k = 0; k <= power; k++) {
      coef[power - k] =
        (coef[power - k] ?? 0) +
        (value / spread ** power) * choose * (-center) ** k;
      choose = (choose * (power - k)) / (k + 1);
    }
  }
  return { coef, predict };
}

/** Gaussian elimination of a square system and its right-hand column. */
function solve(matrix: number[][]) {
  const size = matrix.length;
  function cell(row: number, column: number) {
    return matrix[row]?.[column] ?? 0;
  }
  for (let column = 0; column < size; column++) {
    let pivot = column;
    for (let row = column + 1; row < size; row++)
      if (Math.abs(cell(row, column)) > Math.abs(cell(pivot, column)))
        pivot = row;
    [matrix[column], matrix[pivot]] = [
      matrix[pivot] ?? [],
      matrix[column] ?? [],
    ];
    for (let row = 0; row < size; row++) {
      if (row === column || !cell(column, column)) continue;
      const share = cell(row, column) / cell(column, column);
      matrix[row] = (matrix[row] ?? []).map(
        (value, index) => value - share * cell(column, index)
      );
    }
  }
  return matrix.map((_, row) =>
    cell(row, row) ? cell(row, size) / cell(row, row) : 0
  );
}

/** A curve through a function, dense enough to look smooth. */
export function sampleCurve(
  read: (x: number) => number,
  [from, to]: Point,
  steps = 60
): Point[] {
  return Array.from({ length: steps + 1 }, (_, index) => {
    const x = from + ((to - from) * index) / steps;
    return [x, read(x)];
  });
}

/** Local regression with robust weights, following Vega's. */
export function loess(points: readonly Point[], bandwidth: number): Point[] {
  const order = points.toSorted((a, b) => a[0] - b[0]);
  const xs = order.map(([x]) => x);
  const n = order.length;
  const window = Math.max(2, Math.floor(bandwidth * n));
  let robust = order.map(() => 1);
  let fitted = order.map(() => 0);
  for (let round = 0; round <= 2; round++) {
    let start = 0;
    const weights = robust;
    fitted = xs.map(x => {
      while (
        start + window < n &&
        (xs[start + window] ?? 0) - x <= x - (xs[start] ?? 0)
      )
        start += 1;
      const near = order.slice(start, start + window);
      const reach =
        Math.max(x - (near[0]?.[0] ?? x), (near.at(-1)?.[0] ?? x) - x) || 1;
      const [a, b] = line(
        near,
        near.map(
          ([other], index) =>
            Math.max(0, 1 - (Math.abs(x - other) / reach) ** 3) ** 3 *
            (weights[start + index] ?? 1)
        )
      );
      return a + b * x;
    });
    const residuals = order.map(([, y], index) =>
      Math.abs(y - (fitted[index] ?? 0))
    );
    const middle = quantile(sorted(residuals), 0.5);
    if (middle < 1e-6) break;
    robust = residuals.map(residual => {
      const share = residual / (6 * middle);
      return share >= 1 ? 1e-6 : (1 - share * share) ** 2;
    });
  }
  // Points that share an x average into one.
  const curve = new Map<number, number[]>();
  for (const [index, x] of xs.entries())
    curve.set(x, [...(curve.get(x) ?? []), fitted[index] ?? 0]);
  return [...curve].map(([x, ys]) => [x, mean(ys)]);
}

export type Bins = { start: number; stop: number; step: number };
export type BinOptions = {
  maxbins?: number;
  step?: number;
  steps?: readonly number[];
  minstep?: number;
  base?: number;
  divide?: readonly number[];
  nice?: boolean;
  anchor?: number;
  extent?: readonly [number, number];
};

/** Vega's bin boundaries: the finest round step that keeps to `maxbins`. */
export function binsFor(
  [min, max]: readonly [number, number],
  options: BinOptions
): Bins {
  const { maxbins = 10, base = 10, divide = [5, 2], minstep = 0 } = options;
  const span = max - min || Math.abs(min) || 1;
  let step = options.step;
  if (step === undefined && options.steps?.length) {
    const fitting = options.steps.findIndex(size => size >= span / maxbins);
    const place = fitting < 0 ? options.steps.length : fitting;
    step = options.steps[Math.max(0, place - 1)];
  }
  if (step === undefined) {
    const level = Math.ceil(Math.log(maxbins) / Math.log(base));
    step = Math.max(
      minstep,
      base ** (Math.round(Math.log(span) / Math.log(base)) - level)
    );
    while (Math.ceil(span / step) > maxbins) step *= base;
    for (const divisor of divide)
      if (step / divisor >= minstep && span / (step / divisor) <= maxbins)
        step /= divisor;
  }
  let [start, stop] = [min, max];
  if (options.nice !== false) {
    const digits = step >= 1 ? 0 : Math.floor(-Math.log10(step)) + 1;
    const floor = Math.floor(min / step + 10 ** (-digits - 1)) * step;
    start = min < floor ? floor - step : floor;
    stop = Math.ceil(max / step) * step;
  }
  if (options.anchor !== undefined) {
    const shift =
      options.anchor -
      (start + step * Math.floor((options.anchor - start) / step));
    start += shift;
    stop += shift;
  }
  return { start, stop: stop === start ? start + step : stop, step };
}
