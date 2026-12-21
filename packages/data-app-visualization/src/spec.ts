import { parseDateTime, type MetricFormat } from '@altertable/data-app/format';
import * as v from 'valibot';

import type { ChartUnit } from './chart-unit.ts';
import type { Column, FieldOf } from './row-field.ts';
import { isTimeZone } from './time-zone.ts';

/** A reusable chart or list. Supply the query's row type to check column names. */
export type VisualizationSpec<Row = Record<string, never>> = ResolveColumns<
  CheckedSpec,
  Row
>;

/** Check the description before query results are available. */
export function parseVisualizationSpec(input: unknown): VisualizationSpec {
  return v.parse(selector, input).type.parse(input);
}

/** Check the description against this result set, ready for Visualization. */
export function parseVisualization(input: unknown): {
  spec: CheckedSpec;
  rows: CheckedRow[];
} {
  const { spec, rows } = v.parse(envelope, input);
  return { spec: spec.type.parse(input, rows), rows };
}

type CheckedSpec = ReturnType<(typeof visualizations)[number]['parse']>;
// Replace checked column keys even inside composed series, preserving tuples.
type ResolveColumns<Value, Row> = Value extends keyof CheckedRow
  ? FieldOf<Row, ReadonlyCell<CheckedRow[Value]>>
  : Value extends readonly unknown[]
    ? { readonly [K in keyof Value]: ResolveColumns<Value[K], Row> }
    : Value extends object
      ? { [K in keyof Value]: ResolveColumns<Value[K], Row> }
      : Value;
type ReadonlyCell<T> = T extends readonly unknown[] ? Readonly<T> : T;

const name = v.pipe(v.string(), v.nonEmpty());
const number = v.pipe(v.number(), v.finite());
const label = v.union([name, number]);

function cell<T>(schema: v.GenericSchema<T, T>) {
  return (value: unknown): value is T => v.is(schema, value);
}

const cells = {
  text: cell(name),
  position: cell(number),
  category: cell(v.string()),
  date: cell(
    v.pipe(
      v.string(),
      v.check(
        value =>
          parseDateTime(value.length === 10 ? value + 'T00:00:00Z' : value) !==
          null
      )
    )
  ),
  number: cell(number),
  amount: cell(v.pipe(number, v.minValue(0))),
  path: cell(v.pipe(v.array(name), v.nonEmpty())),
  outcome: cell(v.nullable(v.string())),
  offset: cell(v.pipe(number, v.integer(), v.minValue(0))),
  rate: cell(v.nullable(v.pipe(number, v.minValue(0), v.maxValue(1)))),
  retained: cell(v.nullable(v.pipe(number, v.minValue(0)))),
  measure: cell(v.nullish(number)),
  label: cell(label),
  x: cell(label),
  flag: cell(v.boolean()),
  detail: cell(v.nullish(v.string())),
  href: cell(v.optional(name)),
};

type Cell<Check> = Check extends ((value: unknown) => value is infer T)
  ? T
  : never;
type CheckedRow = {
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

const unit: Schema<ChartUnit> = v.union([
  name,
  v.strictObject({ one: name, other: name }),
]);
const axis = v.optional(v.picklist(['start', 'end']));
const compact = v.optional(v.boolean());
const locale = v.optional(
  v.pipe(
    name,
    v.check(value => {
      try {
        Intl.getCanonicalLocales(value);
        return true;
      } catch {
        return false;
      }
    }, 'Expected a valid locale such as "en-US"')
  )
);
const timeZone = v.pipe(
  name,
  v.check(isTimeZone, 'Expected an IANA time zone such as "Europe/Paris"')
);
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
    currency: v.pipe(
      name,
      v.regex(/^[A-Za-z]{3}$/, 'Expected a three-letter currency code')
    ),
    compact,
    maximumFractionDigits,
    locale,
  }),
]);

const valueFormat = optional(format);

type Rows = Record<string, unknown>[];

const grid = {
  /** Draw horizontal grid lines behind the plotted values. */
  horizontalGrid: optional(v.boolean()),
};

const common = {
  className: optional(name),
};
const base = combine(common, {
  /** Formats values in the visualization. */
  valueFormat,
});
const counts = combine(common, {
  /** Formats counts. Rates use percentage formatting. */
  valueFormat,
  /** Population unit, such as users or sessions. */
  unit: prop(unit),
});
const grouped = combine(counts, grid);

type Field = ReturnType<typeof columns>;

// Keep the field declarations intact for documentation and hide Valibot from consumers.
type Definition<K, E> = {
  type: K;
  parse(input: unknown, rows?: Rows): { type: K } & Output<E>;
};

function visualization<K extends string, E extends Entries<E>>(
  type: K,
  fields: (field: Field, rows?: Rows) => E
): Definition<K, E>;
function visualization(
  type: string,
  fields: (field: Field, rows?: Rows) => v.ObjectEntries
) {
  return {
    type,
    parse(input: unknown, rows?: Rows) {
      const spec = v.strictObject({
        type: v.literal(type),
        ...fields(columns(rows), rows),
      });
      if (!rows) return v.parse(spec, input);
      // Preserve the full path (spec.series[0].value) in validation errors.
      return v.parse(v.object({ spec }), input).spec;
    },
  };
}

const visualizations = [
  visualization('chart', (field, rows) =>
    combine(combine(base, grid), {
      /** Each row's place on the horizontal axis: a `Date` or ISO date string draws
       * a time axis, any other string a category. Repeated or blank values are skipped. */
      x: prop(field('x')),
      /** Keeps every x value a category, in row order, even dates and numbers:
       * for date-like labels whose spacing should not follow elapsed time. */
      categorical: optional(v.boolean()),
      /** The zone whose hours and days a time axis and its readings follow, for x
       * values that are instants. Defaults to UTC. */
      timeZone: optional(timeZone),
      /** Measures to draw, in legend and palette order. */
      series: prop(seriesSchema(rows)),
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
    })
  ),
  visualization('pie', field =>
    combine(base, {
      /** A stable key per part. */
      id: prop(field('text')),
      label: prop(field('text')),
      /** A nonnegative amount; shares use the sum of every part. */
      value: prop(field('amount')),
      /** What the values count, such as "visits". */
      unit: prop(unit),
      /** Hides the legend from sight, for a separate key; it stays for keyboards
       * and screen readers, which reach the parts through it. */
      showLegend: optional(v.boolean()),
    })
  ),
  visualization('beeswarm', field =>
    combine(common, {
      /** The row name for tooltips and menus. Blank names are skipped and reported. */
      label: prop(field('text')),
      /** The first usable Date or finite number sets a time or numeric axis.
       * Invalid values and values of the other type are skipped and reported. */
      x: prop(
        v.union([field('position'), field('date')], issue =>
          typeof issue.input === 'string'
            ? `Expected column "${issue.input}" to contain only numbers or only ISO dates`
            : 'Expected a column name'
        )
      ),
      /** Names `x` in readings, such as "Joined" or "Duration". */
      xLabel: prop(name),
      /** The zone whose hours and days a time axis follows. Defaults to UTC. */
      timeZone: optional(timeZone),
      /** Names number values of `x`, such as `ms`, in readings. Dates need none. */
      xUnit: optional(unit),
      /** Formats numeric ticks and readings. `xUnit` adds the unit to readings. */
      xFormat: optional(format),
      /** What one row is, such as `{ one: 'person', other: 'people' }`. A dot
       * that stands for several rows reads as a count of it, such as "4 people". */
      unit: prop(unit),
      /** Colors dots by category and names it in the legend and readings.
       * Rows with blank categories remain ungrouped. */
      group: optional(field('category')),
      height: optional(v.pipe(number, v.gtValue(0))),
    })
  ),
  visualization('scatter', field =>
    combine(combine(common, grid), {
      /** A stable key per point. */
      id: prop(field('text')),
      label: prop(field('text')),
      x: prop(field('number')),
      y: prop(field('number')),
      xLabel: prop(name),
      yLabel: prop(name),
      xUnit: prop(unit),
      yUnit: prop(unit),
      /** Formats an x value without its unit, which `xUnit` adds. */
      xFormat: optional(format),
      /** Formats a y value without its unit, which `yUnit` adds. */
      yFormat: optional(format),
    })
  ),
  visualization('breakdown', field =>
    combine(base, {
      /** The observed whole, which the parts may not fill. */
      total: prop(v.pipe(number, v.minValue(0))),
      /** A stable key per part. */
      id: prop(field('text')),
      label: prop(field('label')),
      /** A nonnegative amount of `total`. */
      value: prop(field('amount')),
      /** Names what the values count, such as `visitors` or
       * `{ one: 'page', other: 'pages' }`, in readings and menus. */
      unit: optional(unit),
      /** Names the part of `total` no item accounts for, drawn hatched after the
       * items when there is one. Defaults to "Rest". */
      remainderLabel: optional(name),
    })
  ),
  visualization('heatmap', field =>
    combine(base, {
      /** The column a row fills, as shown under the plot. */
      x: prop(field('text')),
      /** The row a row fills, as shown beside the plot. */
      y: prop(field('text')),
      /** A cell's value. A cell without a row, or with a null value, reads as
       * missing, not as zero. */
      value: prop(field('measure')),
      /** Names what the values measure, in readings and above the color scale. */
      valueLabel: prop(name),
      /** Names what the values count, such as `visitors` or
       * `{ one: 'page', other: 'pages' }`, in readings and menus. */
      unit: optional(unit),
      /** The columns in order, such as hours. Defaults to the order rows give. */
      xOrder: optional(v.array(name)),
      /** The rows in order, such as weekdays. Defaults to the order rows give. */
      yOrder: optional(v.array(name)),
      /** Colors two ways from this value, such as 0 for a change. */
      midpoint: optional(number),
      /** Writes each value in its cell when it fits. Defaults to true. */
      cellLabels: optional(v.boolean()),
    })
  ),
  visualization('funnel-flow', field =>
    combine(base, {
      /** A stable key per step. */
      id: prop(field('text')),
      /** What the step is, such as a page. */
      label: prop(field('label')),
      /** How many reached the step. Counts should not grow from step to step. */
      value: prop(field('amount')),
      unit: optional(unit),
      /** Columns to lay out, at least one per step. The goal's count flows on through
       * the rest, so funnels of different lengths line up. */
      columns: optional(v.pipe(number, v.integer(), v.minValue(1))),
      /** Draws the flow's shape alone, with nothing on the move. */
      still: optional(v.boolean()),
      /** The flow color, as a CSS color. */
      color: optional(name),
    })
  ),
  visualization('funnel', field =>
    combine(grouped, {
      /** A step's ID; steps follow the order rows first name them. */
      id: prop(field('text')),
      /** Names a step. Defaults to `id`. */
      label: optional(field('text')),
      /** How many reached the step. */
      value: prop(field('amount')),
      /** The population a row counts, such as a plan; each group draws its own
       * columns. Without it, the rows make one funnel. */
      group: optional(field('text')),
      /** Names a group in the legend and readings. Defaults to `group`. */
      groupLabel: optional(field('text')),
    })
  ),
  visualization('retention', field =>
    combine(grouped, {
      /** The cohort or segment a row belongs to; each group draws one line. */
      group: prop(field('text')),
      /** Names a group in the legend and readings. Defaults to `group`. */
      groupLabel: optional(field('text')),
      /** How many the group started with; the same on each of its rows. */
      cohortSize: prop(field('amount')),
      /** Periods since the start, as a nonnegative integer, such as weeks. */
      offset: prop(field('offset')),
      /** Names a period, such as "Week 2". Defaults to the offset. */
      offsetLabel: optional(field('text')),
      /** The share retained, from 0 to 1, or null for a period not observed. */
      rate: prop(field('rate')),
      /** How many were retained, or null exactly when `rate` is. */
      retained: prop(field('retained')),
      /** Whether the period is still accumulating; drawn as a dotted tail. */
      partial: optional(field('flag')),
    })
  ),
  visualization('journey', field =>
    combine(counts, {
      /** The events the path went through, in order. To split an event by a
       * property, name it with both, such as "Viewed page · /pricing". */
      path: prop(field('path')),
      /** How many followed the path. */
      count: prop(field('amount')),
      /** How the path ended: `converted`, `dropped`, or `truncated` when it
       * stops at the last event loaded; anything else, or null, leaves it
       * unclassified. */
      outcome: optional(field('outcome')),
      /** The flow color, as a CSS color. */
      color: optional(name),
    })
  ),
  visualization('ranked-list', field =>
    combine(base, {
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
    })
  ),
];

const selector = v.object({
  type: v.pipe(
    v.unknown(),
    v.rawTransform(({ dataset, addIssue, NEVER }) => {
      const match = visualizations.find(item => item.type === dataset.value);
      if (match) return match;
      addIssue({
        label: 'type',
        expected: visualizations.map(item => item.type).join(' | '),
      });
      return NEVER;
    })
  ),
});
const envelope = v.strictObject({
  spec: selector,
  rows: v.pipe(
    v.array(v.record(v.string(), v.unknown())),
    v.nonEmpty(),
    // Only the checked column keys returned with these rows can index them.
    v.custom<CheckedRow[]>(Array.isArray)
  ),
});

function columns(rows?: Rows) {
  return function field<K extends keyof typeof cells>(
    kind: K
  ): Schema<Column<K>> {
    return v.custom<Column<K>>(
      key =>
        typeof key === 'string' &&
        key.length > 0 &&
        (!rows ||
          (rows.some(row => Object.hasOwn(row, key)) &&
            rows.every(row => cells[kind](row[key])))),
      issue =>
        typeof issue.input === 'string'
          ? `Expected a ${kind} column named "${issue.input}"`
          : `Expected a ${kind} column name`
    );
  };
}

type Series = Output<ReturnType<typeof seriesFields>[number]>;

function seriesSchema(rows?: Rows): Schema<[Series, ...Series[]]> {
  const [line, filled, stacked] = seriesFields(rows);
  const item: Schema<Series> = v.variant('mark', [
    object(line),
    object(filled),
    object(stacked),
  ]);
  return v.pipe(
    v.tupleWithRest([item], item),
    v.rawCheck(({ dataset, addIssue }) => {
      if (!dataset.typed) return;
      const series = dataset.value;
      const owners = new Set<string>();
      for (const { id, partOf } of series)
        if (partOf === undefined) owners.add(id);

      const ids = new Set<string>();
      for (const [index, entry] of series.entries()) {
        const { id, partOf } = entry;
        if (ids.has(id)) report('id', `Duplicate series ID "${id}"`);
        ids.add(id);
        if (partOf !== undefined && !owners.has(partOf))
          report('partOf', `Expected "${partOf}" to name a legend series`);

        function report(key: 'id' | 'partOf', message: string) {
          const value = entry[key];
          addIssue({
            message,
            input: value,
            path: [
              {
                type: 'array',
                origin: 'value',
                input: series,
                key: index,
                value: entry,
              },
              { type: 'object', origin: 'value', input: entry, key, value },
            ],
          });
        }
      }
    })
  );
}

function seriesFields(rows?: Rows) {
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

function seriesBase(rows?: Rows) {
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
