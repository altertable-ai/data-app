import type { MetricFormat } from '@altertable/data-app/format';
import * as v from 'valibot';

import type { ChartUnit } from './chart-unit.ts';

type Fields = ReturnType<typeof fields>;

/** A checked chart or ranked list, ready to pass to Visualization. */
export type VisualizationSpec = {
  [K in keyof Fields]: { type: K; props: Output<Fields[K]> };
}[keyof Fields];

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
  const entries = fields(parsed.props.rows);
  return v.parse(
    v.variant('type', [
      v.strictObject({
        type: v.literal('chart'),
        props: object(entries.chart),
      }),
      v.strictObject({
        type: v.literal('ranked-list'),
        props: object(entries['ranked-list']),
      }),
    ]),
    parsed
  );
}

const name = v.pipe(v.string(), v.nonEmpty());
const number = v.pipe(v.number(), v.finite());
const label = v.union([name, number]);

function cell<T>(schema: v.GenericSchema<T, T>) {
  return (value: unknown): value is T => v.is(schema, value);
}

const cells = {
  text: cell(name),
  number: cell(number),
  measure: cell(v.nullish(number)),
  label: cell(label),
  x: cell(label),
  flag: cell(v.boolean()),
  detail: cell(v.nullish(v.string())),
  href: cell(v.optional(name)),
};

// A checked key indexes a cell of its own kind, even when the host only
// learns the column names at runtime.
declare const column: unique symbol;
type Column<K extends string> = string & { readonly [column]: K };
type Cell<Check> = Check extends ((value: unknown) => value is infer T)
  ? T
  : never;
type Row = {
  [K in keyof typeof cells as Column<K>]: Cell<(typeof cells)[K]>;
};

const headings = {
  /** What each row is, such as "Page". */
  label: prop(name),
  /** Names the detail column. */
  detail: optional(name),
  value: prop(name),
};

interface RankedListHeadings extends Output<typeof headings> {}
const headingsSchema: Schema<RankedListHeadings> = object(headings);

function fields(rows: Record<string, unknown>[]) {
  const field = columns(rows);
  const item = seriesSchema(rows);
  const base = {
    /** Rows to draw, in display order except on time axes. */
    rows: prop(v.custom<Row[]>(input => input === rows)),
    /** Formats values in the visualization. */
    valueFormat,
    className: optional(name),
  };

  return {
    chart: combine(base, {
      /** Each row's place on the horizontal axis: a `Date` or ISO date string draws
       * a time axis, any other string a category. Repeated or blank values are skipped. */
      x: prop(field('x')),
      /** Keeps every x value a category, in row order, even dates and numbers:
       * for date-like labels whose spacing should not follow elapsed time. */
      categorical: optional(v.boolean()),
      /** Measures to draw, in legend and palette order. */
      series: prop(v.tupleWithRest([item], item)),
      /** Names the period that series' `previous` values come from. */
      comparisonLabel: optional(name),
      /** Horizontal lines at meaningful values, such as a target. */
      references: optional(
        v.array(v.strictObject({ value: number, label: name, axis }))
      ),
      /** IDs of the series the legend hides, to keep them in the URL or state.
       * Without it, the chart keeps its own. Every series stays shown if all are given. */
      hiddenSeries: optional(v.array(name)),
      /** Plot height in pixels, without the legend. By default it follows the
       * chart's width, from 220px in a narrow card to 420px in a wide one. */
      height: optional(v.pipe(number, v.gtValue(0))),
      /** Draw horizontal grid lines behind the plotted values. */
      horizontalGrid: optional(v.boolean()),
    }),
    'ranked-list': combine(base, {
      /** A stable key per row. */
      id: prop(field('text')),
      /** What the row is, with an icon or other content before the text. */
      label: prop(field('label')),
      value: prop(field('number')),
      /** The value in the comparison period, to show what changed. */
      previous: optional(field('measure')),
      /** Another number worth knowing, under `headings.detail`. */
      detail: optional(field('label')),
      /** Names what the values count, such as `visitors` or
       * `{ one: 'page', other: 'pages' }`, in readings and menus. */
      unit: optional(unit),
      /** Which way the change is good news: `up` colors rises green and falls red,
       * `down` the reverse. Without it, changes stay neutral. */
      favorableDirection: optional(v.picklist(['up', 'down'])),
      /** Column headings; without them, numbers take only the room they need. */
      headings: optional(headingsSchema),
      /** Rows that read as chosen, such as the active filter. */
      selected: optional(field('flag')),
      /** Opens the row's own page instead of running its actions. */
      href: optional(field('href')),
      /** Rows to show at first, and how many each "Show more" adds. */
      limit: optional(number),
      /** The fill color, as a CSS color. */
      color: optional(name),
    }),
  };
}

function columns(rows: Record<string, unknown>[]) {
  return function field<K extends keyof typeof cells>(
    kind: K
  ): Schema<Column<K>> {
    return v.custom<Column<K>>(
      key =>
        typeof key === 'string' &&
        key.length > 0 &&
        rows.some(row => Object.hasOwn(row, key)) &&
        rows.every(row => cells[kind](row[key])),
      issue =>
        typeof issue.input === 'string'
          ? `Expected a ${kind} column named "${issue.input}"`
          : `Expected a ${kind} column name`
    );
  };
}

type Series = Output<ReturnType<typeof seriesFields>[number]>;

function seriesSchema(rows: Record<string, unknown>[]): Schema<Series> {
  const [line, filled, stacked] = seriesFields(rows);
  return v.variant('mark', [object(line), object(filled), object(stacked)]);
}

function seriesFields(rows: Record<string, unknown>[]) {
  const measure = columns(rows)('measure');
  const series: SeriesFields = seriesBase(rows);
  const comparable = {
    /** The same measure in the comparison period, aligned to this row. Drawn dashed, with the change in the tooltip. */
    previous: optional(measure),
    stack: optional(v.never()),
  };
  const line = combine(series, { mark: optional(v.literal('line')) });
  const filled = combine(series, {
    mark: prop(v.picklist(['area', 'bar'])),
    /** Fills with diagonal stripes, for a remainder or lost portion. */
    hatched: optional(v.boolean()),
  });

  return [
    combine(line, comparable),
    combine(filled, comparable),
    combine(filled, {
      /** Series with the same stack ID add up. */
      stack: prop(name),
      previous: optional(v.never()),
    }),
  ] as const;
}

// Name the common fields once in the emitted union of series.
interface SeriesFields extends ReturnType<typeof seriesBase> {}

function seriesBase(rows: Record<string, unknown>[]) {
  const field = columns(rows);
  return {
    /** Stable across renders and charts: links highlight series with the same ID. */
    id: prop(name),
    label: prop(name),
    /** Names the quantity in readings, such as `requests` in "Monday: 12 requests",
     * or `{ one: 'request', other: 'requests' }`. Axes omit it. */
    unit: optional(unit),
    /** A numeric field, or a function. Missing values are null and break the line
     * instead of reading as zero. */
    value: prop(field('measure')),
    /** Defaults to the palette slot of the series' position. */
    color: optional(name),
    /** Draws the series against a second value axis at the end of the plot. */
    axis: prop(axis),
    /** Formats this series separately from the other measures. */
    valueFormat,
    /** Labels these values on the plot. */
    callouts: optional(v.array(v.picklist(['min', 'max', 'last']))),
    /** A second line under the value in readings, such as "120 of 400 users". */
    detail: optional(field('detail')),
    /** Samples still accumulating, such as the current week: lines turn dashed and bars hatched. */
    partial: optional(field('flag')),
    /** The ID of the series this one belongs to: it has no legend entry of its own,
     * and hides and highlights with its owner, like a funnel's drop-off portion. */
    partOf: optional(name),
  };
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

const valueFormat = optional(format);

type Schema<T> = v.GenericSchema<unknown, T>;

// Keep only Standard Schema's output in the public declarations. These
// helpers return the original validators, so paths and errors stay intact.
type Property<T> = {
  readonly '~standard': { readonly types?: { readonly output: T } };
};

function optional<T>(schema: Schema<T>): Property<T | undefined> {
  return v.optional(schema);
}

function prop<T>(schema: Schema<T>): Property<T> {
  return schema;
}

type Entries<E> = Record<keyof E, Property<unknown>>;
type Value<P> = P extends Property<infer T> ? T : never;

type Output<E> = E extends unknown
  ? {
      [K in keyof E as undefined extends Value<E[K]> ? never : K]: Value<E[K]>;
    } & {
      [K in keyof E as undefined extends Value<E[K]> ? K : never]?: Value<E[K]>;
    }
  : never;

// Only local schemas pass through this boundary. The overload preserves
// the fields' output types without exporting the validator implementation.
function object<E extends Entries<E>>(
  entries: E
): v.StrictObjectSchema<
  {
    [K in keyof E]: undefined extends Value<E[K]>
      ? v.OptionalSchema<Schema<Exclude<Value<E[K]>, undefined>>, undefined>
      : Schema<Value<E[K]>>;
  },
  undefined
>;
function object(entries: v.ObjectEntries) {
  return v.strictObject(entries);
}

// Keep field documentation in emitted declarations when composing schemas.
function combine<A, B>(a: A, b: B) {
  return { ...a, ...b };
}
