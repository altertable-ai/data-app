import type { MetricFormat } from '@altertable/data-app/format';
import * as v from 'valibot';

import type { ChartUnit } from './chart-unit.ts';

/** A checked chart or ranked list, ready to pass to Visualization. */
export type VisualizationSpec = v.InferOutput<ReturnType<typeof schema>>;

/** Parse a decoded JSON object. Throws on unknown props or incompatible columns. */
export function parseVisualization(input: unknown): VisualizationSpec {
  const parsed = v.parse(
    v.looseObject({
      props: v.looseObject({
        rows: v.pipe(v.array(v.record(v.string(), v.unknown())), v.nonEmpty()),
      }),
    }),
    input
  );
  // Check columns against the same rows the renderer receives.
  return v.parse(schema(parsed.props.rows), parsed);
}

// Keep validation pipelines out of the types every React consumer checks.
type Schema<Output> = v.GenericSchema<unknown, Output>;

const name: Schema<string> = v.pipe(v.string(), v.nonEmpty());
const number: Schema<number> = v.pipe(v.number(), v.finite());
const label = v.union([name, number]);
const cells = {
  text: name,
  number,
  measure: v.nullish(number),
  label,
  x: label,
  flag: v.boolean(),
  detail: v.nullish(v.string()),
  href: v.optional(name),
};

// A checked key indexes a cell of its own kind, even when the host only
// learns the column names at runtime.
type Row = {
  [K in keyof typeof cells as string & v.Brand<K>]: v.InferOutput<
    (typeof cells)[K]
  >;
};

function schema(rows: Record<string, unknown>[]) {
  const field = columns(rows);
  const item: SeriesSchema = seriesSchema(field);
  const base = {
    /** Rows to draw, in display order except on time axes. */
    rows: v.custom<Row[]>(input => input === rows),
    /** Formats values in the visualization. */
    valueFormat,
    className: v.optional(name),
  };

  return v.variant('type', [
    v.strictObject({
      type: v.literal('chart'),
      props: v.strictObject(
        combine(base, {
          /** Each row's place on the horizontal axis: a `Date` or ISO date string draws
           * a time axis, any other string a category. Repeated or blank values are skipped. */
          x: field('x'),
          /** Keeps every x value a category, in row order, even dates and numbers:
           * for date-like labels whose spacing should not follow elapsed time. */
          categorical: v.optional(v.boolean()),
          /** Measures to draw, in legend and palette order. */
          series: v.tupleWithRest([item], item),
          /** Names the period that series' `previous` values come from. */
          comparisonLabel: v.optional(name),
          /** Horizontal lines at meaningful values, such as a target. */
          references: v.optional(
            v.array(v.strictObject({ value: number, label: name, axis }))
          ),
          /** IDs of the series the legend hides, to keep them in the URL or state.
           * Without it, the chart keeps its own. Every series stays shown if all are given. */
          hiddenSeries: v.optional(v.array(name)),
          /** Plot height in pixels, without the legend. By default it follows the
           * chart's width, from 220px in a narrow card to 420px in a wide one. */
          height: v.optional(v.pipe(number, v.gtValue(0))),
          /** Draw horizontal grid lines behind the plotted values. */
          horizontalGrid: v.optional(v.boolean()),
        })
      ),
    }),
    v.strictObject({
      type: v.literal('ranked-list'),
      props: v.strictObject(
        combine(base, {
          /** A stable key per row. */
          id: field('text'),
          /** What the row is, with an icon or other content before the text. */
          label: field('label'),
          value: field('number'),
          /** The value in the comparison period, to show what changed. */
          previous: v.optional(field('measure')),
          /** Another number worth knowing, under `headings.detail`. */
          detail: v.optional(field('label')),
          /** Names what the values count, such as `visitors` or
           * `{ one: 'page', other: 'pages' }`, in readings and menus. */
          unit: v.optional(unit),
          /** Which way the change is good news: `up` colors rises green and falls red,
           * `down` the reverse. Without it, changes stay neutral. */
          favorableDirection: v.optional(v.picklist(['up', 'down'])),
          /** Column headings; without them, numbers take only the room they need. */
          headings: v.optional(
            v.strictObject({
              /** What each row is, such as "Page". */
              label: name,
              /** Names the detail column. */
              detail: v.optional(name),
              value: name,
            })
          ),
          /** Rows that read as chosen, such as the active filter. */
          selected: v.optional(field('flag')),
          /** Opens the row's own page instead of running its actions. */
          href: v.optional(field('href')),
          /** Rows to show at first, and how many each "Show more" adds. */
          limit: v.optional(number),
          /** The fill color, as a CSS color. */
          color: v.optional(name),
        })
      ),
    }),
  ]);
}

function columns(rows: Record<string, unknown>[]) {
  return function field<K extends keyof typeof cells>(
    kind: K
  ): Schema<string & v.Brand<K>> {
    return v.pipe(
      name,
      v.check(
        key =>
          rows.some(row => Object.hasOwn(row, key)) &&
          rows.every(row => v.is(cells[kind], row[key])),
        issue => `Expected a ${kind} column named "${issue.input}"`
      ),
      v.brand(kind)
    );
  };
}

// A named interface keeps the tuple head and rest from each emitting the
// complete union of line, filled and stacked series in the declaration file.
interface SeriesSchema extends ReturnType<typeof seriesSchema> {}

function seriesSchema(field: ReturnType<typeof columns>) {
  const measure = field('measure');
  const series = {
    /** Stable across renders and charts: links highlight series with the same ID. */
    id: name,
    label: name,
    /** Names the quantity in readings, such as `requests` in "Monday: 12 requests",
     * or `{ one: 'request', other: 'requests' }`. Axes omit it. */
    unit: v.optional(unit),
    /** A numeric field, or a function. Missing values are null and break the line
     * instead of reading as zero. */
    value: measure,
    /** Defaults to the palette slot of the series' position. */
    color: v.optional(name),
    /** Draws the series against a second value axis at the end of the plot. */
    axis,
    /** Formats this series separately from the other measures. */
    valueFormat,
    /** Labels these values on the plot. */
    callouts: v.optional(v.array(v.picklist(['min', 'max', 'last']))),
    /** A second line under the value in readings, such as "120 of 400 users". */
    detail: v.optional(field('detail')),
    /** Samples still accumulating, such as the current week: lines turn dashed and bars hatched. */
    partial: v.optional(field('flag')),
    /** The ID of the series this one belongs to: it has no legend entry of its own,
     * and hides and highlights with its owner, like a funnel's drop-off portion. */
    partOf: v.optional(name),
  };
  const comparable = {
    /** The same measure in the comparison period, aligned to this row. Drawn dashed, with the change in the tooltip. */
    previous: v.optional(measure),
    stack: v.optional(v.never()),
  };
  const line = combine(series, { mark: v.optional(v.literal('line')) });
  const filled = combine(series, {
    mark: v.picklist(['area', 'bar']),
    /** Fills with diagonal stripes, for a remainder or lost portion. */
    hatched: v.optional(v.boolean()),
  });

  return v.variant('mark', [
    v.strictObject(combine(line, comparable)),
    v.strictObject(combine(filled, comparable)),
    v.strictObject(
      combine(filled, {
        /** Series with the same stack ID add up. */
        stack: name,
        previous: v.optional(v.never()),
      })
    ),
  ]);
}

// Keep field documentation in emitted declarations when composing schemas.
function combine<A extends v.ObjectEntries, B extends v.ObjectEntries>(
  a: A,
  b: B
) {
  return { ...a, ...b };
}

const unit: Schema<ChartUnit> = v.union([
  name,
  v.strictObject({ one: name, other: name }),
]);
const axis = v.optional(v.picklist(['start', 'end']));
const compact = v.optional(v.boolean());
const locale = v.optional(name);
const maximumFractionDigits = v.optional(
  v.pipe(number, v.integer(), v.minValue(0), v.maxValue(100))
);
const format: Schema<MetricFormat> = v.variant('kind', [
  v.strictObject({ kind: v.literal('count'), compact, locale }),
  v.strictObject({
    kind: v.literal('ratio'),
    maximumFractionDigits,
    signed: v.optional(v.boolean()),
    locale,
  }),
  v.strictObject({
    kind: v.literal('currency'),
    currency: name,
    compact,
    maximumFractionDigits,
    locale,
  }),
]);

const valueFormat = v.optional(format);
