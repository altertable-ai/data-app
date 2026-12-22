import { dateTicks } from './chart-model.ts';
import { plotHeight } from './frame-size.ts';
import type { VisualizationSpec } from './spec.ts';

export type PlotView = Extract<
  VisualizationSpec,
  { type: 'plot' }
>['views'][number];
export type PlotAxis = NonNullable<PlotView['x']>;

/** A view's plot area in pixels, and the outer box its labels fill. */
export type PlotBox = {
  view: PlotView;
  left: number;
  top: number;
  width: number;
  height: number;
  outerLeft: number;
  outerRight: number;
  outerTop: number;
};

type Measure = (text: string) => number;

/** Views narrower than this stack instead of sitting side by side. */
const narrowest = 170;
const [columnGap, rowGap] = [24, 20];
const bandHeight = 26;

/** Place views on their grid, with axes that line up along rows and columns. */
export function layOutPlot(
  views: readonly PlotView[],
  width: number,
  // Heights do not depend on the text, so a guess does before it is measured.
  measure: Measure = text => text.length * 7
): { boxes: PlotBox[]; height: number } {
  const cells = place(views, width);
  const columns = Math.max(1, ...cells.map(cell => cell.x + cell.width));
  const rows = Math.max(1, ...cells.map(cell => cell.y + cell.height));
  const step = (width + columnGap) / columns;
  const margins = cells.map(({ view }) => ({
    top:
      (view.title ? 22 : 4) +
      (shown(view.y)?.label || shown(view.yEnd)?.label ? 24 : 4),
    bottom: shown(view.x) ? (view.x?.label ? 44 : 26) : 4,
    left: labelRoom(view.y, width, measure),
    right: labelRoom(view.yEnd, width, measure) || (view.x ? 10 : 0),
  }));

  const heights = Array.from({ length: rows }, () => 0);
  for (const [index, { view, y, width: across, height }] of cells.entries()) {
    const room = across * step - columnGap;
    const { top = 0, bottom = 0 } = margins[index] ?? {};
    const wanted =
      top +
      bottom +
      inner(view, room, views.length === 1) -
      (height - 1) * rowGap;
    for (let row = y; row < y + height; row++)
      heights[row] = Math.max(heights[row] ?? 0, wanted / height);
  }
  const tops = heights.map((_, row) =>
    heights.slice(0, row).reduce((sum, height) => sum + height + rowGap, 0)
  );

  const boxes = cells.map(({ view, x, y, width: across, height }, index) => {
    const own = margins[index];
    // Plots in one column start together, and plots in one row end together.
    const beside = margins.filter(
      (_, other) => cells[other]?.x === x && cells[other].width === across
    );
    const level = margins.filter(
      (_, other) => cells[other]?.y === y && cells[other].height === height
    );
    const [left, right] = [
      Math.max(0, ...beside.map(margin => margin.left)),
      Math.max(0, ...beside.map(margin => margin.right)),
    ];
    const top = Math.max(own?.top ?? 0, ...level.map(margin => margin.top));
    const bottom = Math.max(...level.map(margin => margin.bottom));
    const outerLeft = x * step;
    const outerRight = outerLeft + across * step - columnGap;
    const outerTop = tops[y] ?? 0;
    const outerBottom =
      (tops[y + height - 1] ?? 0) + (heights[y + height - 1] ?? 0);
    return {
      view,
      outerLeft,
      outerRight,
      outerTop,
      left: outerLeft + left,
      top: outerTop + top,
      width: Math.max(1, outerRight - outerLeft - left - right),
      height: Math.max(1, outerBottom - outerTop - top - bottom),
    };
  });
  return {
    boxes,
    height: heights.reduce((sum, height) => sum + height + rowGap, -rowGap),
  };
}

type Cell = {
  view: PlotView;
  x: number;
  y: number;
  width: number;
  height: number;
};

function place(views: readonly PlotView[], width: number): Cell[] {
  const cells = views.map(view => ({
    view,
    x: view.column,
    y: view.row,
    width: view.columnSpan ?? 1,
    height: view.rowSpan ?? 1,
  }));
  const columns = Math.max(1, ...cells.map(cell => cell.x + cell.width));
  const step = (width + columnGap) / columns;
  if (
    cells.every(
      cell => cell.width * step - columnGap >= narrowest || columns === 1
    )
  )
    return cells;
  // Too narrow for the grid: keep the reading order and wrap where it fits.
  const fit = Math.max(
    1,
    Math.floor((width + columnGap) / (narrowest + columnGap))
  );
  return cells
    .toSorted((a, b) => a.y - b.y || a.x - b.x)
    .map(({ view }, index) => ({
      view,
      x: index % fit,
      y: Math.floor(index / fit),
      width: 1,
      height: 1,
    }));
}

/** The plot area's height, which grows with the categories down the side. */
function inner(view: PlotView, width: number, alone: boolean) {
  const base = alone
    ? plotHeight(width) - 30
    : Math.min(240, Math.max(130, width * 0.5));
  if (!view.x && !view.y) return Math.min(alone ? 280 : 220, width);
  return view.y?.scale === 'band'
    ? Math.max(
        alone ? Math.min(base, view.y.domain.length * 56) : 0,
        view.y.domain.length * bandHeight
      )
    : base;
}

function shown(axis: PlotAxis | undefined) {
  return axis?.hidden ? undefined : axis;
}

/** The widest label's room, up to a third of the page. */
function labelRoom(
  axis: PlotAxis | undefined,
  width: number,
  measure: Measure
) {
  if (!axis || axis.hidden) return 0;
  const labels = axisTicks(axis, 200, false, measure);
  const widest = Math.max(0, ...labels.map(tick => measure(tick.label)));
  return Math.ceil(Math.min(widest, width / 3, 180)) + 9;
}

/** The values an axis labels, with round dates for times without their own. */
export function axisTicks(
  axis: PlotAxis,
  length: number,
  across: boolean,
  measure: Measure
): readonly { value: string | number; label: string }[] {
  if (axis.ticks) return axis.ticks;
  if (axis.scale === 'band')
    return axis.domain.map(key => ({ value: key, label: key || '(blank)' }));
  if (axis.scale !== 'time') return [];
  return dateTicks(
    [Math.min(...axis.domain), Math.max(...axis.domain)],
    length,
    across ? measure : () => 18
  ).map(({ time, label }) => ({ value: time, label }));
}
