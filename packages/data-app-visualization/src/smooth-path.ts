type CurvePoint = readonly [x: number, y: number, ...rest: number[]];

/** A smooth curve through every point. It follows a natural cubic spline, with
 * each slope limited so the curve strays at most a pixel past the two
 * points it joins. It never crosses `edge`, a y with every point on one side,
 * such as the pixel of zero. `draws` picks the stretches to draw. */
export function smoothPath<Point extends CurvePoint>(
  points: readonly Point[],
  edge?: number,
  draws: (from: Point, to: Point) => boolean = () => true
): string {
  const count = points.length;
  const first = points[0];
  if (!first) return '';
  if (count === 1)
    return draws(first, first) ? `M${first[0] - 1},${first[1]}h2` : '';
  const step = curveSteps(points, edge);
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
    path += step(index, index + 1);
  }
  return path;
}

/** Draws the curve of `smoothPath` one step at a time, between neighboring
 * points in either direction, so another shape can follow parts of it. */
export function curveSteps(points: readonly CurvePoint[], edge?: number) {
  const count = points.length;
  const slopes = count <= 2 || count > 4000 ? null : curveSlopes(points, edge);
  return (from: number, to: number) => {
    const a = points[from] as CurvePoint;
    const b = points[to] as CurvePoint;
    if (!slopes) return `L${b[0]},${b[1]}`;
    const third = (b[0] - a[0]) / 3;
    return (
      `C${a[0] + third},${a[1] + third * (slopes[from] ?? 0)} ` +
      `${b[0] - third},${b[1] - third * (slopes[to] ?? 0)} ` +
      `${b[0]},${b[1]}`
    );
  };
}

/** How far a curve may bulge past the data between two points, in pixels. It
 * lets peaks round off between samples without inventing a visible one. */
const curveBulge = 1;

/** The curve's slope at each point: the spline's, within the limits that
 * `smoothPath` keeps. */
function curveSlopes(points: readonly CurvePoint[], edge: number | undefined) {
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
