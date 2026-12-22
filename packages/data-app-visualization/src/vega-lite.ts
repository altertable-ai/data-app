import { parseVisualization } from './spec.ts';
import { chartOf } from './vega-lite-chart.ts';
import type { Row } from './vega-lite-data.ts';
import { shapePlot } from './vega-lite-plot.ts';
import { createReport, isRecord } from './vega-lite-report.ts';
import { readViews } from './vega-lite-view.ts';

/** A Vega-Lite spec that `parseVegaLiteSpec` checked: one view, or views that
 * are layered, repeated, or placed side by side. */
export type VegaLiteSpec = {
  mark?: string | { type: string };
  encoding?: Readonly<Record<string, object | null>>;
  transform?: readonly object[];
  layer?: readonly object[];
  facet?: object;
  repeat?: readonly string[] | object;
  spec?: object;
  concat?: readonly object[];
  hconcat?: readonly object[];
  vconcat?: readonly object[];
};

/** Check a Vega-Lite spec before query results are available. Save `spec`, not a
 * translation of it: series and categories depend on each result. `ignored` lists
 * the styling that the SDK replaces, such as `mark.color`. */
export function parseVegaLiteSpec(input: unknown): {
  spec: VegaLiteSpec;
  ignored: string[];
} {
  const { ignored } = planVegaLite(input);
  // Planning succeeded, so the fields have the shapes the type names.
  return { spec: input as VegaLiteSpec, ignored };
}

/** Translate a Vega-Lite spec for this result set, ready for Visualization. Rows
 * come from the query, so the spec carries no data. */
export function parseVegaLite(
  input: unknown
): ReturnType<typeof parseVisualization> {
  if (!isRecord(input) || !Array.isArray(input.rows))
    throw new Error('Expected { spec, rows }.');
  const { shape } = planVegaLite(input.spec);
  const rows: unknown[] = input.rows;
  if (!rows.length)
    throw new Error(
      'rows: the query returned no rows. The spec is valid; show an empty state instead.'
    );
  if (!rows.every(isRecord)) throw new Error('rows: expected objects.');
  return parseVisualization(shape(rows));
}

/** Prefer one of the SDK's own charts, which know their data, over a plot, which
 * draws any marks. Throws one error that lists every problem. */
function planVegaLite(input: unknown): {
  ignored: string[];
  shape: (rows: readonly Row[]) => object;
} {
  if (!isRecord(input)) throw new Error('Expected a Vega-Lite spec object.');
  const report = createReport();
  const plan = readViews(input, report);
  if (!plan) throw new Error([...report.problems].join('\n'));
  const { view, params } = plan;
  const chart = chartOf(view, params);
  return {
    ignored: [...new Set([...report.ignored, ...(chart?.ignored ?? [])])],
    shape: chart?.shape ?? (rows => shapePlot(view, params, rows)),
  };
}
