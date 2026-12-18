import { monotonePath } from './chart-model.ts';

/** A point of a drawn line, in pixels. */
export type PathPoint = readonly [x: number, y: number];

/** An SVG path through `points` as `Chart` draws its lines: smooth, but never
 * past the data. A point whose `y` is not finite breaks the line there. */
export function linePath(points: readonly PathPoint[]): string {
  return runs(points).map(monotonePath).join('');
}

/** An SVG path filling between a `linePath` and the horizontal line at
 * `baseline`, such as the plot's bottom; gaps split it like the line. */
export function areaPath(points: readonly PathPoint[], baseline: number) {
  return runs(points)
    .map(run => {
      const first = run[0];
      const last = run.at(-1);
      if (!first || !last) return '';
      return `${monotonePath(run)}L${last[0]},${baseline}L${first[0]},${baseline}Z`;
    })
    .join('');
}

function runs(points: readonly PathPoint[]) {
  const result: PathPoint[][] = [];
  let run: PathPoint[] = [];
  for (const point of points) {
    if (Number.isFinite(point[0]) && Number.isFinite(point[1])) run.push(point);
    else if (run.length) {
      result.push(run);
      run = [];
    }
  }
  if (run.length) result.push(run);
  return result;
}
