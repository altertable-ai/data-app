import {
  dateTimeFormat,
  type DateFormat,
  type MetricFormat,
} from '@altertable/data-app/format';
import * as v from 'valibot';

import { chartKeys } from './chart-keys.ts';
import { parseChartTime } from './chart-time.ts';
import type { ChartUnit } from './chart-unit.ts';
import { scaleTypes } from './plot-scale.ts';
import type { Column, FieldOf } from './row-field.ts';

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
  date: cell(v.pipe(v.string(), v.check(isDate))),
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
  value: cell(v.nullish(v.union([v.string(), number, v.boolean()]))),
  moment: cell(v.nullish(v.pipe(v.string(), v.check(isDate)))),
  place: cell(v.nullish(v.union([number, v.string()]))),
  setting: cell(v.nullish(number)),
  note: cell(v.nullish(v.string())),
};

function isDate(value: string) {
  return parseChartTime(value) !== null;
}

/** What each kind of column holds, for the JSON Schema. */
const contents: Record<keyof typeof cells, string> = {
  text: 'nonempty text',
  position: 'numbers',
  category: 'text',
  date: 'ISO 8601 dates or timestamps',
  number: 'numbers',
  amount: 'numbers of 0 or more',
  path: 'nonempty lists of text',
  outcome: 'text or null',
  offset: 'whole numbers of 0 or more',
  rate: 'numbers from 0 to 1, or null',
  retained: 'numbers of 0 or more, or null',
  measure: 'numbers, or null where missing',
  label: 'nonempty text or numbers',
  x: 'nonempty text, ISO 8601 dates, or numbers',
  flag: 'booleans',
  detail: 'text or null',
  href: 'URLs',
  value: 'text, numbers or booleans, or null',
  moment: 'ISO 8601 dates or timestamps, or null',
  place: 'text or numbers, or null',
  setting: 'numbers, or null',
  note: 'text or null',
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
  /** Names the `detail` column. */
  detail: optional(name),
  /** Names the `value` column. */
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
const maximumFractionDigits = v.optional(
  v.pipe(number, v.integer(), v.minValue(0), v.maxValue(100))
);
const format: Schema<MetricFormat> = v.variant('kind', [
  v.pipe(
    v.strictObject({ kind: v.literal('count'), compact, locale }),
    v.description('A plain number. `compact` writes 1200 as 1.2K.')
  ),
  v.pipe(
    v.strictObject({
      kind: v.literal('ratio'),
      maximumFractionDigits,
      signed: v.optional(v.boolean()),
      locale,
    }),
    v.description(
      'A share written as a percentage: 0.25 reads 25%. `signed` adds + to gains, for a change.'
    )
  ),
  v.pipe(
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
    v.description(
      'Money in an ISO 4217 `currency`, such as USD. `compact` writes $1200 as $1.2K.'
    )
  ),
]);

const missing = v.optional(v.string());
const dateFormat: Schema<DateFormat> = v.variant('kind', [
  v.strictObject({ kind: v.literal('date'), locale, missing }),
  v.strictObject({
    kind: v.literal('dateTime'),
    locale,
    missing,
    precision: v.optional(v.picklist(['minute', 'second'])),
    timeZone: v.optional(
      v.pipe(
        name,
        v.check(value => {
          try {
            return Boolean(dateTimeFormat('en-US', { timeZone: value }));
          } catch {
            return false;
          }
        }, 'Expected a valid time zone such as "Europe/Paris"')
      )
    ),
  }),
]);

type Rows = Record<string, unknown>[];

const grid = {
  /** Draws horizontal grid lines behind the values. */
  horizontalGrid: optional(v.boolean()),
};

const common = {
  /** A CSS class, for a page with its own styles. */
  className: optional(name),
};
const base = combine(common, {
  /** How to write the values. Defaults to plain numbers. */
  valueFormat: optional(format),
});
const counts = combine(common, {
  /** How to write the counts. Rates are always percentages. */
  valueFormat: optional(format),
  /** What is counted, such as "users" or `{ one: 'user', other: 'users' }`. */
  unit: prop(unit),
});
const grouped = combine(counts, grid);

type Field = ReturnType<typeof columns>;

// Keep the field declarations intact for documentation and hide Valibot from consumers.
type Definition<K, E> = {
  type: K;
  parse(input: unknown, rows?: Rows): { type: K } & Output<E>;
};

type Report = (path: readonly (string | number)[], message: string) => void;

/** Reports what one field alone cannot show, at the field to change. */
type Check<Spec> = (spec: Spec, report: Report, rows: Rows) => void;

function visualization<K extends string, Checked, E extends Entries<E>>(
  type: K,
  description: string,
  check: Check<Checked> | null,
  // Rejects fields the check could not read, without inferring them from it.
  fields: (
    field: Field,
    rows?: Rows
  ) => E & (Output<E> extends Checked ? unknown : never)
): Definition<K, E>;
function visualization(
  type: string,
  description: string,
  check: Check<Record<string, unknown>> | null,
  fields: (field: Field, rows?: Rows) => v.ObjectEntries
) {
  function schema(rows?: Rows) {
    return v.pipe(
      v.strictObject({
        type: v.literal(type),
        ...fields(columns(rows), rows),
      }),
      v.rawCheck(({ dataset, addIssue }) => {
        if (!dataset.typed) {
          return;
        }
        const value = dataset.value;
        check?.(
          value,
          (path, message) => addIssue({ message, ...issueAt(value, path) }),
          rows ?? []
        );
      })
    );
  }
  return {
    type,
    // For the JSON Schema that the build derives.
    description,
    schema,
    parse(input: unknown, rows?: Rows) {
      const spec = schema(rows);
      if (!rows) return v.parse(spec, input);
      // Preserve the full path (spec.series[0].value) in validation errors.
      return v.parse(v.object({ spec }), input).spec;
    },
  };
}

/** Where in `input` an issue is, as Valibot reports nested ones. */
function issueAt(
  input: unknown,
  path: readonly (string | number)[]
): { input: unknown; path?: [v.IssuePathItem, ...v.IssuePathItem[]] } {
  const items: v.IssuePathItem[] = [];
  let value = input;
  for (const key of path) {
    const parent = value as Record<string | number, unknown>;
    value = parent[key];
    items.push({ type: 'unknown', origin: 'value', input: parent, key, value });
  }
  const [first, ...rest] = items;
  return first ? { input: value, path: [first, ...rest] } : { input };
}

/** Rejects rows that a visualization could only skip, because an earlier row
 * has the same value in every column that `fields` name. */
function oneRowPer<Name extends string>(
  ...fields: readonly Name[]
): Check<{ readonly [Key in Name]?: string }> {
  return (spec, report, rows) => {
    const used = fields.filter(field => spec[field] !== undefined);
    const names = used.map(field => String(spec[field]));
    const message = repeatedRows(
      names,
      rows.map(row => JSON.stringify(names.map(column => row[column])))
    );
    if (message) report([used.at(-1) ?? ''], message);
  };
}

/** Says how many rows repeat a key, or undefined when each has its own. */
function repeatedRows(
  columns: readonly string[],
  keys: readonly (string | number)[]
) {
  const repeats = keys.length - new Set(keys).size;
  if (repeats === 0) return undefined;
  const names = columns.map(column => `"${column}"`).join(' and ');
  return `Expected one row per ${names}, but ${repeats} ${repeats === 1 ? 'row repeats' : 'rows repeat'} an earlier one. Aggregate them in the query`;
}

const plotMarks = [
  'line',
  'area',
  'bar',
  'point',
  'rule',
  'tick',
  'text',
  'trail',
  'arc',
  'image',
] as const;
export const plotShapes = [
  'circle',
  'square',
  'cross',
  'diamond',
  'triangle-up',
  'triangle-down',
  'triangle-right',
  'triangle-left',
] as const;

const span: Schema<[number, number]> = v.tuple([number, number]);
const plotGuide = {
  /** Names what the axis measures. */
  label: optional(name),
  /** Draws no axis. */
  hidden: optional(v.boolean()),
};
const plotBandFields = combine(plotGuide, {
  /** Gives each category an equal place. */
  scale: prop(v.literal('band')),
  /** The categories in order. */
  domain: prop(v.array(v.string())),
  /** Labeled categories. Defaults to all of them. */
  ticks: optional(
    v.array(v.strictObject({ value: v.string(), label: v.string() }))
  ),
});
const plotRangeFields = combine(plotGuide, {
  /** Places numbers, or times in epoch milliseconds. */
  scale: prop(v.picklist(scaleTypes)),
  /** The first and last value. */
  domain: prop(span),
  /** Labeled values. Defaults to round dates on a `time` scale. */
  ticks: optional(
    v.array(v.strictObject({ value: number, label: v.string() }))
  ),
  /** The power of a `pow` scale. */
  exponent: optional(number),
  /** The base of a `log` scale. */
  base: optional(number),
  /** Where a `symlog` scale turns from linear to logarithmic. */
  constant: optional(number),
});
interface PlotBand extends Output<typeof plotBandFields> {}
interface PlotRange extends Output<typeof plotRangeFields> {}
const plotAxis: Schema<PlotBand | PlotRange> = v.variant('scale', [
  object(plotBandFields),
  object(plotRangeFields),
]);

const plotLayerFields = {
  /** The rows this layer draws: those with this `layer` value. */
  id: prop(name),
  mark: prop(v.picklist(plotMarks)),
  /** The direction bars grow and lines fill. Defaults to `vertical`. */
  orient: optional(v.picklist(['vertical', 'horizontal'])),
  /** The value axis at the end of the plot. */
  axis: prop(axis),
  /** Which end of a text sits on its place. */
  anchor: optional(v.picklist(['start', 'end'])),
  placement: optional(v.picklist(['above', 'below'])),
};
interface PlotLayer extends Output<typeof plotLayerFields> {}
const plotLayer: Schema<PlotLayer> = object(plotLayerFields);

const plotViewFields = {
  title: optional(name),
  /** Where the view sits in the grid, from 0. */
  column: prop(v.pipe(number, v.integer(), v.minValue(0))),
  row: prop(v.pipe(number, v.integer(), v.minValue(0))),
  columnSpan: optional(v.pipe(number, v.integer(), v.minValue(1))),
  rowSpan: optional(v.pipe(number, v.integer(), v.minValue(1))),
  /** Views without `x` and `y` draw arcs around a center. */
  x: optional(plotAxis),
  y: optional(plotAxis),
  yEnd: optional(plotAxis),
  layers: prop(v.array(plotLayer)),
};
interface PlotView extends Output<typeof plotViewFields> {}
const plotView: Schema<PlotView> = object(plotViewFields);

const plotKeyFields = {
  label: optional(name),
  /** Low to high colors, for numbers. */
  ramp: optional(
    v.strictObject({ colors: v.array(name), low: v.string(), high: v.string() })
  ),
  items: optional(
    v.array(
      object({
        label: prop(v.string()),
        color: optional(name),
        shape: optional(v.picklist(plotShapes)),
        /** A point's radius, or a line's width. */
        size: optional(number),
        /** Draws the entry as a line, in this SVG dash pattern; "" is solid. */
        dash: optional(v.string()),
        opacity: optional(number),
        /** Pointing at the entry picks out the rows with this `group`. */
        group: optional(v.string()),
      })
    )
  ),
};
interface PlotKey extends Output<typeof plotKeyFields> {}
const plotKey: Schema<PlotKey> = object(plotKeyFields);

// The build copies field comments to the JSON Schema, and the components share
// them, so write what holds for both agents and React authors.
const visualizations = [
  visualization(
    'chart',
    'Lines, bars, areas or a mix of them. Use it to follow measures over time or along a numeric scale, or to compare a few categories side by side. One row per x value with one column per series, or one row per x value and group.',
    checkChart,
    (field, rows) =>
      combine(combine(base, grid), {
        /** Where each row sits on the horizontal axis. All dates make a time axis,
         * all numbers a numeric axis, and text one category per row, in row
         * order. Each value appears once, or once per group when `series` has a
         * `group`. */
        x: prop(field('x')),
        /** Names what `x` holds, such as "Response time (ms)", beside its axis. */
        xLabel: optional(name),
        /** How to write a numeric `x`. Dates and categories label themselves. */
        xFormat: optional(format),
        /** Names what the values measure, beside their axis: one name, or one per
         * axis when some series use `axis: 'end'`. */
        yLabel: optional(axisLabels),
        /** `horizontal` draws bars across, a row per x value, for long names, and
         * draws only bars. `vertical` keeps columns, for ordered categories such as
         * hours. By default, a single bar series turns horizontal when its names do
         * not fit. */
        orientation: optional(v.picklist(['vertical', 'horizontal'])),
        /** Treats dates and numbers as categories: evenly spaced, in row order. */
        categorical: optional(v.boolean()),
        /** The measures to draw, in legend order. When each row holds one group, as
         * `GROUP BY day, plan` returns, pass one measure with its `group` column
         * instead of a list: each group becomes a series. */
        series: prop(seriesSchema(rows)),
        /** Names what the series' `previous` values are, such as "Previous month",
         * "Plan" or "Control group". */
        comparisonLabel: optional(name),
        /** Horizontal lines at meaningful values, such as a target or a limit. */
        references: optional(
          v.array(v.strictObject({ value: number, label: name, axis }))
        ),
        /** IDs of series to hide. They stay in the legend. If every series is
         * listed, all of them show. */
        hiddenSeries: optional(v.array(name)),
        /** Plot height in pixels, without the legend. By default it follows the
         * width, from 220px to 420px, and horizontal bars grow with their rows. */
        height: optional(v.pipe(number, v.gtValue(0))),
      })
  ),
  visualization(
    'pie',
    'Shares of a whole that the parts add up to. Use it for a handful of parts; use `ranked-list` for many, and `breakdown` when the total is known separately. One row per part.',
    oneRowPer('id'),
    field =>
      combine(base, {
        /** Identifies the part. Unique per row. */
        id: prop(field('text')),
        /** The part's name, as shown in the legend. */
        label: prop(field('text')),
        /** The part's amount. Shares are computed from the sum of all rows. */
        value: prop(field('amount')),
        /** What the values count, such as "visits". */
        unit: optional(unit),
        /** Set to false to hide the legend. */
        showLegend: optional(v.boolean()),
      })
  ),
  visualization(
    'beeswarm',
    'One dot per row along a single axis. Use it to show how individual items spread, cluster or stand out, such as response times or signup dates. One row per item, not aggregated.',
    null,
    field =>
      combine(common, {
        /** The item's name, as shown in its tooltip. */
        label: prop(field('text')),
        /** The item's position on the axis. The whole column holds either numbers
         * or dates, never both. */
        x: prop(
          v.union([field('position'), field('date')], issue =>
            typeof issue.input === 'string'
              ? `Expected column "${issue.input}" to contain only numbers or only ISO dates`
              : 'Expected a column name'
          )
        ),
        /** Names what `x` measures, such as "Duration" or "Joined". */
        xLabel: prop(name),
        /** The unit of a numeric `x`, such as "ms". Leave it out for dates. */
        xUnit: optional(unit),
        /** How to write a numeric `x`, without its unit. */
        xFormat: optional(format),
        /** What one row is, such as `{ one: 'person', other: 'people' }`. */
        unit: prop(unit),
        /** The item's category, which sets its color. */
        group: optional(field('category')),
        /** Plot height in pixels. */
        height: optional(v.pipe(number, v.gtValue(0))),
      })
  ),
  visualization(
    'scatter',
    'One point per row, placed by two measures. Use it to see whether two numbers move together and which items stand apart. One row per item.',
    oneRowPer('id'),
    field =>
      combine(combine(common, grid), {
        /** Identifies the point. Unique per row. */
        id: prop(field('text')),
        /** The item's name, as shown in its tooltip. */
        label: prop(field('text')),
        /** The measure on the horizontal axis. */
        x: prop(field('number')),
        /** The measure on the vertical axis. */
        y: prop(field('number')),
        /** Names what `x` measures, such as "Orders". */
        xLabel: prop(name),
        /** Names what `y` measures, such as "Spend". */
        yLabel: prop(name),
        /** The item's category, which sets its color. */
        group: optional(field('category')),
        /** The unit of `x`, such as "orders". */
        xUnit: optional(unit),
        /** The unit of `y`, such as "USD". */
        yUnit: optional(unit),
        /** How to write `x` values, without their unit. */
        xFormat: optional(format),
        /** How to write `y` values, without their unit. */
        yFormat: optional(format),
      })
  ),
  visualization(
    'breakdown',
    'One bar split into parts of a known total. Use it when the total is known and the parts may not fill it, such as progress to a goal or quota use. One row per part.',
    oneRowPer('id'),
    field =>
      combine(base, {
        /** The whole, as a number rather than a column. The parts may add up to
         * less, and the rest is drawn hatched. */
        total: prop(v.pipe(number, v.minValue(0))),
        /** Identifies the part. Unique per row. */
        id: prop(field('text')),
        /** The part's name. */
        label: prop(field('label')),
        /** The part's amount, in the same unit as `total`. */
        value: prop(field('amount')),
        /** What the values count, such as "visitors" or
         * `{ one: 'page', other: 'pages' }`. */
        unit: optional(unit),
        /** Names what the parts leave of `total`. Defaults to "Rest". */
        remainderLabel: optional(name),
      })
  ),
  visualization(
    'heatmap',
    'A grid of colored cells. Use it to find patterns in one measure across two dimensions, such as weekday by hour or plan by country. One row per cell.',
    oneRowPer('y', 'x'),
    field =>
      combine(base, {
        /** The cell's column, as shown under the grid. */
        x: prop(field('text')),
        /** The cell's row, as shown beside the grid. */
        y: prop(field('text')),
        /** The cell's value. A null or absent cell reads as missing, not as zero. */
        value: prop(field('measure')),
        /** Names what the columns are, under the grid. */
        xLabel: optional(name),
        /** Names what the rows are, above the grid. */
        yLabel: optional(name),
        /** Names what the values measure, above the color scale. */
        valueLabel: prop(name),
        /** What the values count, such as "visitors" or
         * `{ one: 'page', other: 'pages' }`. */
        unit: optional(unit),
        /** Every `x` value in display order. Defaults to the order of the rows. */
        xOrder: optional(v.array(name)),
        /** Every `y` value in display order. Defaults to the order of the rows. */
        yOrder: optional(v.array(name)),
        /** Uses two colors, for values below and above this one, such as 0 for a
         * change. */
        midpoint: optional(number),
        /** Set to false to leave the values out of the cells. */
        cellLabels: optional(v.boolean()),
      })
  ),
  visualization(
    'funnel-flow',
    'One funnel as a narrowing stream, with the count and drop-off at each step. Use it to show where a single population leaves; use `funnel` to compare groups. One row per step, in order.',
    oneRowPer('id'),
    field =>
      combine(base, {
        /** Identifies the step. Unique per row. */
        id: prop(field('text')),
        /** The step's name. */
        label: prop(field('label')),
        /** How many reached the step. It should not grow from one step to the next. */
        value: prop(field('amount')),
        /** What is counted, such as "users" or `{ one: 'user', other: 'users' }`. */
        unit: optional(unit),
        /** How many columns to lay out, at least one per step, to line up funnels
         * of different lengths. */
        columns: optional(v.pipe(number, v.integer(), v.minValue(1))),
        /** Set to true to draw the flow without animation. */
        still: optional(v.boolean()),
        /** The flow color, as a CSS color. */
        color: optional(name),
      })
  ),
  visualization(
    'funnel',
    'Conversion through ordered steps, as columns with percentages of the first step. Use it to compare conversion, also between groups. One row per step, or per group and step, in step order.',
    oneRowPer('group', 'id'),
    field =>
      combine(grouped, {
        /** Identifies the step. Steps follow the order in which rows first name them. */
        id: prop(field('text')),
        /** The step's name. Defaults to `id`. */
        label: optional(field('text')),
        /** How many reached the step, as a count rather than a rate. */
        value: prop(field('amount')),
        /** The population the row counts, such as a plan or country. Each group
         * draws its own columns. Without it, the rows make one funnel. */
        group: optional(field('text')),
        /** The group's name. Defaults to `group`. */
        groupLabel: optional(field('text')),
      })
  ),
  visualization(
    'retention',
    'The share of each cohort that is still active after each period, one line per cohort. Use it to compare how groups come back. One row per group and period.',
    oneRowPer('group', 'offset'),
    field =>
      combine(grouped, {
        /** The cohort or segment the row belongs to, such as a signup week or plan. */
        group: prop(field('text')),
        /** The group's name. Defaults to `group`. */
        groupLabel: optional(field('text')),
        /** How many the group started with. The same on each of its rows. */
        cohortSize: prop(field('amount')),
        /** Periods since the start: 0 for the first, then 1, 2 and so on. */
        offset: prop(field('offset')),
        /** The period's name, such as "Week 2". Defaults to `offset`. */
        offsetLabel: optional(field('text')),
        /** The share retained: `retained` divided by `cohortSize`. Null for a
         * period that has not happened yet. */
        rate: prop(field('rate')),
        /** How many were retained. Null exactly when `rate` is. */
        retained: prop(field('retained')),
        /** True for a period still in progress, which is drawn dotted. */
        partial: optional(field('flag')),
      })
  ),
  visualization(
    'journey',
    'The paths people take from event to event, as flows between steps. Use it when the order of events is not fixed in advance; use `funnel` when it is. One row per distinct path.',
    null,
    field =>
      combine(counts, {
        /** The events of the path, in order. To split an event by a property, name
         * both, such as "Viewed page · /pricing". */
        path: prop(field('path')),
        /** How many followed exactly this path. */
        count: prop(field('amount')),
        /** How the path ended: `converted`, `dropped`, or `truncated` when it was
         * cut at the last event loaded. Anything else reads as unknown. */
        outcome: optional(field('outcome')),
        /** The flow color, as a CSS color. */
        color: optional(name),
      })
  ),
  visualization(
    'ranked-list',
    'A list of labeled bars with their values. Use it for top items, for many categories or long names, and to show the change from a previous value. One row per item, sorted as it should appear.',
    oneRowPer('id'),
    field =>
      combine(base, {
        /** Identifies the item. Unique per row. */
        id: prop(field('text')),
        /** The item's name. */
        label: prop(field('label')),
        /** The number that sets the bar's length. */
        value: prop(field('number')),
        /** The value to compare with, such as the prior period's. Shows the change. */
        previous: optional(field('measure')),
        /** One more fact to show per row, under `headings.detail`. */
        detail: optional(field('label')),
        /** What the values count, such as "visitors" or
         * `{ one: 'page', other: 'pages' }`. */
        unit: optional(unit),
        /** Which way a change from `previous` is good news: `up` colors rises green
         * and falls red, `down` the reverse. Without it, changes stay neutral. */
        favorableDirection: optional(v.picklist(['up', 'down'])),
        /** Column headings. Without them, the list has none. */
        headings: optional(headingsSchema),
        /** True for rows to highlight, such as the current item. */
        selected: optional(field('flag')),
        /** A page the row links to. */
        href: optional(field('href')),
        /** How many rows to show at first, and how many "Show more" adds. */
        limit: optional(number),
        /** The bar color, as a CSS color. */
        color: optional(name),
      })
  ),
  visualization(
    'table',
    'Rows and columns of text, numbers and dates. Use it when people need to read exact values or several facts per item; use `ranked-list` to compare one number. One row per item.',
    checkTable,
    (field, rows) =>
      combine(common, {
        /** Identifies the row. Unique per row. */
        id: prop(field('label')),
        /** The columns in display order. The first one names each row. */
        columns: prop(tableColumnsSchema(rows)),
        /** The column to sort by at first. Defaults to the order of the rows. */
        defaultSort: optional(tableSortSchema),
        /** Splits the table into pages. A static page shows every row. */
        pagination: optional(v.strictObject({ pageSize: count })),
        /** Shows only the first rows after sorting, as a preview. */
        limit: optional(count),
      })
  ),
  visualization(
    'plot',
    'Marks placed one by one, on scales the spec sets. Use it only for what no other type draws; a Vega-Lite spec is translated into one. One row per mark, with its place, color and size already computed.',
    null,
    field =>
      combine(common, {
        /** One view, or several that share a page, such as small multiples. */
        views: prop(v.array(plotView)),
        /** What the colors, shapes, and sizes mean. */
        keys: optional(v.array(plotKey)),
        /** The layer that draws each row. */
        layer: prop(field('text')),
        /** Names a mark in its reading. Rows without a name are drawn, but have
         * no tooltip, as a reference line or a gap in a line. */
        label: optional(field('detail')),
        /** A mark's values as text, a line per value. */
        reading: optional(field('detail')),
        /** The legend entry a mark belongs to. */
        group: optional(field('note')),
        /** Rows with the same path join into one line or area. */
        path: optional(field('note')),
        /** A category, a number, or a time in epoch milliseconds. */
        x: optional(field('place')),
        y: optional(field('place')),
        /** Where a mark that covers a range ends. */
        x2: optional(field('place')),
        y2: optional(field('place')),
        /** Where a mark starts in its category's band, from 0 to 1. */
        xOffset: optional(field('setting')),
        yOffset: optional(field('setting')),
        /** How much of the band it takes, from 0 to 1. */
        xSpan: optional(field('setting')),
        ySpan: optional(field('setting')),
        /** An arc's start and end, as shares of the circle. */
        theta: optional(field('setting')),
        theta2: optional(field('setting')),
        /** An arc's inner and outer edge, as shares of the radius. */
        radius: optional(field('setting')),
        radius2: optional(field('setting')),
        /** A CSS color. */
        color: optional(field('note')),
        /** A point's radius, a line's width, or a text's size, in pixels. */
        size: optional(field('setting')),
        opacity: optional(field('setting')),
        shape: optional(field('note')),
        /** An SVG dash pattern, such as "6 4". */
        dash: optional(field('note')),
        /** Turns a mark clockwise, in degrees. */
        angle: optional(field('setting')),
        text: optional(field('note')),
        /** An image's address: `https:` or `data:image/`. */
        image: optional(field('note')),
        /** Opens from the mark's menu. */
        href: optional(field('note')),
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
    return v.pipe(
      v.custom<Column<K>>(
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
      ),
      v.description(`Names a result column that holds ${contents[kind]}.`)
    );
  };
}

const axisLabels: Schema<string | { start: string; end: string }> = v.union([
  name,
  v.strictObject({ start: name, end: name }),
]);

type ChartCheck = {
  x: string;
  xFormat?: unknown;
  categorical?: boolean;
  orientation?: 'vertical' | 'horizontal';
  series: [Series, ...Series[]] | GroupedSeries;
};

/** More groups than the palette has colors read as repeats of each other. */
const groupLimit = 10;

function checkChart(
  { x, xFormat, categorical, orientation, series }: ChartCheck,
  report: Report,
  rows: Rows
) {
  const measures = Array.isArray(series) ? series : [series];
  if (orientation === 'horizontal')
    for (const [index, { mark }] of measures.entries())
      if (mark !== 'bar')
        report(
          Array.isArray(series)
            ? ['series', index, 'mark']
            : ['series', 'mark'],
          'Expected mark "bar", the only mark a horizontal chart draws'
        );
  // The column schema has already checked the cells of `x`: none is blank.
  const { scale, keys } = chartKeys(
    rows.map(row => row[x] as string | number),
    categorical
  );
  if (xFormat !== undefined && rows.length > 0 && scale !== 'linear')
    report(
      ['xFormat'],
      `Expected a numeric "${x}" column to format; dates and categories label themselves`
    );
  if (Array.isArray(series)) {
    const repeated = repeatedRows([x], keys.map(String));
    if (repeated)
      report(
        ['x'],
        `${repeated}, or set "group" in "series" to draw a series per group`
      );
    return;
  }
  const { group } = series;
  const repeated = repeatedRows(
    [x, group],
    rows.map((row, index) => JSON.stringify([keys[index], row[group]]))
  );
  if (repeated) report(['x'], repeated);
  const groups = new Set(rows.map(row => row[group]));
  if (groups.size > groupLimit)
    report(
      ['series', 'group'],
      `Expected at most ${groupLimit} groups in "${group}", but found ${groups.size}. Keep the largest in the query and add up the rest as "other"`
    );
}

type Series = Output<ReturnType<typeof seriesFields>[number]>;
type GroupedSeries = Output<ReturnType<typeof groupedFields>[number]>;

/** A list of measures, or one measure with the column that splits it. */
function seriesSchema(
  rows?: Rows
): Schema<[Series, ...Series[]] | GroupedSeries> {
  const [line, filled, stacked] = groupedFields(rows);
  const grouped: Schema<GroupedSeries> = stackable(
    v.variant('mark', [object(line), object(filled)]),
    object(stacked)
  );
  const list = seriesListSchema(rows);
  return choose(
    list,
    grouped,
    input =>
      typeof input === 'object' && input !== null && !Array.isArray(input)
  );
}

/** Checks a series against the options its `stack` calls for, so an issue is
 * about the field at fault instead of `stack`. */
function stackable<A, S>(alone: Schema<A>, stacked: Schema<S>): Schema<A | S> {
  return choose(
    alone,
    stacked,
    input =>
      typeof input === 'object' &&
      input !== null &&
      'stack' in input &&
      input.stack !== undefined
  );
}

/** Picks a schema by the input's shape, so an issue keeps its path instead of
 * failing a union. The JSON Schema lists the `options`. */
function choose<A, B>(
  first: Schema<A>,
  second: Schema<B>,
  isSecond: (input: unknown) => boolean
): Schema<A | B> {
  const schema = v.lazy((input): Schema<A | B> =>
    isSecond(input) ? second : first
  );
  return Object.assign(schema, { options: [first, second] });
}

function seriesListSchema(rows?: Rows): Schema<[Series, ...Series[]]> {
  const [line, filled, stacked] = seriesFields(rows);
  const item: Schema<Series> = stackable(
    v.variant('mark', [object(line), object(filled)]),
    object(stacked)
  );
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
  return byMarkFields(seriesBase(rows), rows);
}

function groupedFields(rows?: Rows) {
  return byMarkFields(groupedBase(rows), rows);
}

/** The options each mark takes beside the ones every series has. */
function byMarkFields<Base>(series: Base, rows?: Rows) {
  const measure = columns(rows)('measure');
  const comparable = {
    /** What to compare `value` with on the same row, such as the prior period or a
     * plan. Drawn dashed, or as a second bar in horizontal charts, with the change
     * in the tooltip. Name it with the chart's `comparisonLabel`. */
    previous: optional(measure),
    stack: optional(v.never()),
  };
  const line = combine(series, {
    /** How to draw the series: a line unless set to `bar` or `area`. */
    mark: optional(v.literal('line')),
  });
  const filled = combine(series, {
    /** `bar` for separate amounts, `area` for a running volume. */
    mark: prop(v.picklist(['area', 'bar'])),
    /** Fills with diagonal stripes, for a remainder or lost portion. */
    hatched: optional(v.boolean()),
  });

  return [
    combine(line, comparable),
    combine(filled, comparable),
    combine(filled, {
      /** Series with the same `stack` text pile up into one total. The groups of
       * one measure all share it. */
      stack: prop(name),
      previous: optional(v.never()),
    }),
  ] as const;
}

// Name the common fields once in the emitted unions of series.
interface SeriesFields extends ReturnType<typeof seriesFieldsOf> {}
interface GroupedFields extends ReturnType<typeof groupedFieldsOf> {}

function seriesBase(rows?: Rows): SeriesFields {
  return seriesFieldsOf(rows);
}

function groupedBase(rows?: Rows): GroupedFields {
  return groupedFieldsOf(rows);
}

function seriesFieldsOf(rows?: Rows) {
  return combine(measureFields(rows), {
    /** Identifies the series. Unique in the chart. Charts highlight series with
     * the same ID together. */
    id: prop(name),
    /** The series' name, as shown in the legend. */
    label: prop(name),
    /** A CSS color. By default, series take the palette's colors in order. */
    color: optional(name),
    /** The ID of the series this one belongs to, such as a drop-off drawn on top
     * of its step. They share one legend entry. */
    partOf: optional(name),
  });
}

function groupedFieldsOf(rows?: Rows) {
  return combine(measureFields(rows), {
    /** The group a row belongs to, such as its plan. Each group becomes a series
     * named after it. At most 10 groups. A group without a row at an x value has a
     * gap there, not a zero. */
    group: prop(columns(rows)('text')),
    /** Groups in legend, stack and color order. Others follow in row order. */
    groupOrder: optional(v.array(name)),
  });
}

function measureFields(rows?: Rows) {
  const field = columns(rows);
  return {
    /** What the values count, such as "requests" or
     * `{ one: 'request', other: 'requests' }`. Shown in tooltips, not on the axis. */
    unit: optional(unit),
    /** The measure to draw. A null value leaves a gap, unlike zero. */
    value: prop(field('measure')),
    /** `end` draws the series against a second value axis, for a different unit or
     * scale. Defaults to `start`. */
    axis: prop(axis),
    /** How to write this series' values, when it differs from the chart's
     * `valueFormat`. */
    valueFormat: optional(format),
    /** Which values to label on the plot. */
    callouts: optional(v.array(v.picklist(['min', 'max', 'last']))),
    /** A second line in the tooltip, such as "120 of 400 users". */
    detail: optional(field('detail')),
    /** True for values still accumulating, such as the current week. Lines turn
     * dashed and bars hatched. */
    partial: optional(field('flag')),
  };
}

const count = v.pipe(number, v.integer(), v.minValue(1));

type TableColumnSpec = Output<ReturnType<typeof tableColumnFields>[number]>;
type TableSortSpec = {
  /** ID of a sortable column. */
  column: string;
  direction: 'ascending' | 'descending';
};

const tableSortSchema: Schema<TableSortSpec> = v.strictObject({
  column: name,
  direction: v.picklist(['ascending', 'descending']),
});

function tableColumnsSchema(
  rows?: Rows
): Schema<[TableColumnSpec, ...TableColumnSpec[]]> {
  const [text, numeric, datetime] = tableColumnFields(rows);
  const column: Schema<TableColumnSpec> = v.variant('type', [
    object(text),
    object(numeric),
    object(datetime),
  ]);
  return v.tupleWithRest([column], column);
}

function tableColumnFields(rows?: Rows) {
  const field = columns(rows);
  const shared = {
    /** Identifies the column. Unique in the table. A number column with the ID of a
     * chart's series highlights with it. */
    id: prop(name),
    /** The column's heading. */
    label: prop(name),
    /** What the column means, such as a metric's definition, shown on hover. */
    description: optional(name),
    /** `low` hides the column first when the table is too narrow. */
    priority: optional(v.literal('low')),
  };
  return [
    combine(shared, {
      /** What the column holds: text unless set to `number` or `datetime`. */
      type: optional(v.literal('text')),
      /** The value to show. */
      value: prop(field('value')),
      /** Marks each value with a color, the same one it has in charts. */
      category: optional(v.boolean()),
    }),
    combine(shared, {
      /** `number` for measures, which align, format and add up. */
      type: prop(v.literal('number')),
      /** The value to show. Null reads as missing, unlike zero. */
      value: prop(field('measure')),
      /** How to write the values. Defaults to plain numbers. */
      valueFormat: optional(format),
      /** What the values count, such as "visitors" or
       * `{ one: 'page', other: 'pages' }`. */
      unit: optional(unit),
      /** Draws each value as a bar behind it, against the column's largest value. */
      bar: optional(v.boolean()),
      /** The value to compare with, such as the prior period's. Shows the change. */
      previous: optional(field('measure')),
      /** Which way a change from `previous` is good news: `up` colors rises green
       * and falls red, `down` the reverse. Without it, changes stay neutral. */
      favorableDirection: optional(v.picklist(['up', 'down'])),
      /** Adds the sum or average of every row to a footer. The first column names
       * the footer, so it cannot have a total. */
      total: optional(v.picklist(['sum', 'average'])),
    }),
    combine(shared, {
      /** `datetime` for dates and timestamps. */
      type: prop(v.literal('datetime')),
      /** The date or time to show. */
      value: prop(field('moment')),
      /** `{ kind: 'date' }` for calendar days, or `{ kind: 'dateTime' }` with its
       * `precision`, `timeZone` and `locale`. By default, dates read as days and
       * timestamps as times. */
      valueFormat: optional(dateFormat),
    }),
  ] as const;
}

function checkTable(
  spec: {
    id: string;
    columns: [TableColumnSpec, ...TableColumnSpec[]];
    defaultSort?: TableSortSpec;
  },
  report: Report,
  rows: Rows
) {
  oneRowPer('id')(spec, report, rows);
  const ids = new Set<string>();
  for (const [index, { id }] of spec.columns.entries()) {
    if (ids.has(id))
      report(['columns', index, 'id'], `Duplicate column ID "${id}"`);
    ids.add(id);
  }
  const [first] = spec.columns;
  if (first.type === 'number' && first.total !== undefined)
    report(
      ['columns', 0, 'total'],
      'The first column names the totals row, so it cannot show a total'
    );
  const { defaultSort } = spec;
  if (defaultSort && !ids.has(defaultSort.column))
    report(
      ['defaultSort', 'column'],
      `Expected "${defaultSort.column}" to name a column ID`
    );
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
