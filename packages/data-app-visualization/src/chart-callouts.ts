import type {
  ChartCallout,
  ChartData,
  ChartLayout,
  ChartSize,
  ChartTextMeasure,
  SeriesData,
} from './chart-model.ts';
import { lowerBound } from './sorted-search.ts';
import { spreadLabels } from './spread-labels.ts';

/** A value labeled on the plot: its point, and the center of its text. */
export type PlacedCallout = {
  series: SeriesData;
  kind: ChartCallout;
  x: number;
  y: number;
  value: number;
  label: string;
  labelX: number;
  labelY: number;
};

/** From a point to a label beside it, clear of the dot. */
const besideGap = 7;
/** From a point to the center of a label above or below it. */
const stackedGap = 17;
const labelHeight = 16;
const dotRadius = 4;

/** Labels the lowest, highest, and latest samples. The latest value of a line
 * sits beside its point when `latestBeside`; others take the first spot above
 * or below their point that covers the fewest labels, dots, and lines. */
export function placeCallouts(
  layout: Pick<ChartLayout, 'plot' | 'x' | 'start' | 'end' | 'shapes' | 'band'>,
  latestBeside: boolean,
  measure: ChartTextMeasure
): PlacedCallout[] {
  const { plot, x, start, end, band } = layout;
  const beside: PlacedCallout[] = [];
  const stacked: PlacedCallout[] = [];
  for (const { series, y, line, bars } of layout.shapes) {
    if (line === null && bars === null) continue;
    const found = calloutSamples(series.top, start, end);
    const placed = new Set<number>();
    // The latest value wins where callouts coincide, since it reads in the series color.
    for (const kind of ['last', 'max', 'min'] as const) {
      const index = found[kind];
      if (
        index === undefined ||
        !series.callouts.includes(kind) ||
        placed.has(index)
      )
        continue;
      placed.add(index);
      const px = x[index] ?? 0;
      const py = y[index] ?? 0;
      const value = series.values[index] ?? 0;
      const label = series.short(value);
      const callout = { series, kind, x: px, y: py, value, label, labelY: py };
      if (
        kind === 'last' &&
        latestBeside &&
        line !== null &&
        index === x.length - 1
      ) {
        const labelX =
          px + band / 2 + besideGap + labelWidth(label, measure) / 2;
        beside.push({ ...callout, labelX });
      } else stacked.push({ ...callout, labelX: px });
    }
  }
  const spread = spreadLabels(beside, callout => callout.labelY, {
    gap: labelHeight,
    within: [plot.top, plot.bottom],
  });
  const result = beside.map(callout => ({
    ...callout,
    labelY: spread(callout),
  }));
  const taken = [
    ...[...beside, ...stacked].map(dot =>
      boxAround(dot.x, dot.y, dotRadius, dotRadius)
    ),
    ...result.map(callout => labelBox(callout, measure)),
  ];
  for (const callout of stacked) {
    const half = labelWidth(callout.label, measure) / 2;
    let best = callout;
    let fewest = Infinity;
    for (const [shift, side] of spots(callout)) {
      const labelX = Math.max(
        plot.left + half,
        Math.min(plot.right - half, callout.x + shift * (half + dotRadius))
      );
      const labelY = callout.y + side * stackedGap;
      const spot = { ...callout, labelX, labelY };
      const box = labelBox(spot, measure);
      // Lower, a label would cover the axis labels.
      if (box.bottom > plot.bottom || box.top < 0) continue;
      const covered =
        taken.filter(other => overlaps(box, other)).length +
        linesUnder(layout, box);
      if (covered < fewest) {
        best = spot;
        fewest = covered;
      }
    }
    result.push(best);
    taken.push(labelBox(best, measure));
  }
  return result;
}

/** Where a label may sit, best first, as steps across and down from its point:
 * past the end of its bar or on the outer side of its line, then on the other
 * side, then off to either side. */
function spots({ series, kind, value }: PlacedCallout) {
  const outer = (series.mark === 'bar' ? value < 0 : kind === 'min') ? 1 : -1;
  return [0, -1, 1].flatMap(across => [
    [across, outer] as const,
    [across, -outer] as const,
  ]);
}

type Box = { left: number; right: number; top: number; bottom: number };

function boxAround(
  x: number,
  y: number,
  halfWidth: number,
  halfHeight: number
): Box {
  return {
    left: x - halfWidth,
    right: x + halfWidth,
    top: y - halfHeight,
    bottom: y + halfHeight,
  };
}

function labelBox(callout: PlacedCallout, measure: ChartTextMeasure) {
  return boxAround(
    callout.labelX,
    callout.labelY,
    labelWidth(callout.label, measure) / 2,
    labelHeight / 2
  );
}

/** The text and the halo around it. */
function labelWidth(label: string, measure: ChartTextMeasure) {
  return measure(label, 'value') + 6;
}

function overlaps(a: Box, b: Box) {
  return (
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
  );
}

/** How many lines cross a box, at its start, center, and end. */
function linesUnder(
  { x, shapes }: Pick<ChartLayout, 'x' | 'shapes'>,
  box: Box
) {
  let count = 0;
  for (const at of [box.left, (box.left + box.right) / 2, box.right]) {
    // A label at the plot's edge starts or ends right on a sample.
    const next = Math.min(Math.max(lowerBound(x, at), 1), x.length - 1);
    const from = x[next - 1] ?? NaN;
    const share = (at - from) / ((x[next] ?? NaN) - from);
    for (const { line, y, previous, previousY } of shapes)
      for (const values of [line && y, previous && previousY]) {
        if (!values) continue;
        const before = values[next - 1] ?? NaN;
        const crossing = before + ((values[next] ?? NaN) - before) * share;
        if (crossing > box.top && crossing < box.bottom) count++;
      }
  }
  return count;
}

/** The room the latest values need beside their points, or 0 when no line
 * labels its last sample or the chart is too narrow to spare it. Hidden series
 * count too, so toggling one never moves the plot. */
export function latestLabelRoom<Row>(
  data: ChartData<Row>,
  size: ChartSize,
  measure: ChartTextMeasure
) {
  let widest = 0;
  for (const series of data.series) {
    const value = series.values.at(-1) ?? NaN;
    if (
      series.mark === 'bar' ||
      !series.callouts.includes('last') ||
      !Number.isFinite(value)
    )
      continue;
    widest = Math.max(widest, labelWidth(series.short(value), measure));
  }
  return widest === 0 || widest > size.width * 0.2
    ? 0
    : Math.ceil(widest + besideGap);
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
