import { smoothPath } from './smooth-path.ts';

/** A point of a drawn line, in pixels. */
export type PathPoint = readonly [x: number, y: number];

/** An SVG path through `points` as `Chart` draws its lines: smooth, and at
 * most a pixel past the data. A point whose `y` is not finite breaks the line there. */
export function linePath(points: readonly PathPoint[]): string {
  return runs(points)
    .map(run => smoothPath(run))
    .join('');
}

/** An SVG path filling down from a `linePath` to `baseline`: a y, such as
 * the plot's bottom, or a second line's points, such as a range's low end,
 * paired with `points` by index. Gaps in either split it like the line. */
export function areaPath(
  points: readonly PathPoint[],
  baseline: number | readonly PathPoint[]
) {
  let path = '';
  let start = 0;
  for (let index = 0; index <= points.length; index++) {
    const point = points[index];
    const low = typeof baseline === 'number' ? point : baseline[index];
    if (point && low && finite(point) && finite(low)) continue;
    if (index > start) {
      const run = points.slice(start, index);
      const first = run[0] as PathPoint;
      const last = run.at(-1) as PathPoint;
      path +=
        typeof baseline === 'number'
          ? `${smoothPath(run, baseline)}L${last[0]},${baseline}L${first[0]},${baseline}Z`
          : `${smoothPath(run)}L${smoothPath(baseline.slice(start, index).reverse()).slice(1)}Z`;
    }
    start = index + 1;
  }
  return path;
}

function finite(point: PathPoint) {
  return Number.isFinite(point[0]) && Number.isFinite(point[1]);
}

function runs(points: readonly PathPoint[]) {
  const result: PathPoint[][] = [];
  let run: PathPoint[] = [];
  for (const point of points) {
    if (finite(point)) run.push(point);
    else if (run.length) {
      result.push(run);
      run = [];
    }
  }
  if (run.length) result.push(run);
  return result;
}
