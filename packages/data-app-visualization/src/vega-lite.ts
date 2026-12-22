import { parseVisualization } from './spec.ts';
import { isRecord, planVegaLite, type VegaLiteSpec } from './vega-lite-plan.ts';
import { shapeRows } from './vega-lite-rows.ts';

export type { VegaLiteSpec } from './vega-lite-plan.ts';

/** Check a Vega-Lite spec before query results are available. Save `spec`, not a
 * translation of it: series and categories depend on each result. `ignored` lists
 * the styling that the SDK replaces, such as `mark.color`. */
export function parseVegaLiteSpec(input: unknown): {
  spec: VegaLiteSpec;
  ignored: string[];
} {
  const { spec, ignored } = planVegaLite(input);
  return { spec, ignored };
}

/** Translate a Vega-Lite spec for this result set, ready for Visualization. Rows
 * come from the query, so the spec carries no data. */
export function parseVegaLite(
  input: unknown
): ReturnType<typeof parseVisualization> {
  if (!isRecord(input) || !Array.isArray(input.rows))
    throw new Error('Expected { spec, rows }.');
  const { plan } = planVegaLite(input.spec);
  const rows: unknown[] = input.rows;
  if (!rows.length)
    throw new Error(
      'rows: the query returned no rows. The spec is valid; show an empty state instead.'
    );
  if (!rows.every(isRecord)) throw new Error('rows: expected objects.');
  return parseVisualization(shapeRows(plan, rows));
}
