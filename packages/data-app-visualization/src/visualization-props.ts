import type { MetricFormat } from '@altertable/data-app/format';
import type { ReactNode } from 'react';

import type { Column, RowField } from './row-field.ts';
import type { parseVisualization } from './spec.ts';

type Parsed = ReturnType<typeof parseVisualization>;
type CheckedRow = Parsed['rows'][number];
export type SpecProps<Type extends Parsed['spec']['type']> = {
  /** Rows to draw, in display order except on time axes. */
  rows: Parsed['rows'];
} & Omit<Extract<Parsed['spec'], { type: Type }>, 'type'>;

type SeriesSpec = SpecProps<'chart'>['series'][0];
export type ChartMark = NonNullable<SeriesSpec['mark']>;

/** How a chart formats values: a metric format, or a function for other units. */
export type ChartValueFormat = MetricFormat | ((value: number) => string);

/** A value label drawn on the plot: the lowest, highest, or latest value. */
export type ChartCallout = NonNullable<SeriesSpec['callouts']>[number];

/** One measure, read from each row and drawn as a line, filled area, or bars. */
export type ChartSeries<Row> = SharedProps<Row, SeriesSpec>;

/** What every chart row maps to on the horizontal axis: a time, a number such as
 * a period offset, or a category name. ISO date strings read as times. */
export type ChartXValue = Date | number | string;

type Cell<Key extends keyof CheckedRow> =
  Key extends Column<'label'>
    ? ReactNode
    : Key extends Column<'x'>
      ? ChartXValue
      : Key extends Column<'position' | 'date'>
        ? Date | number
        : CheckedRow[Key] extends readonly string[]
          ? readonly string[]
          : CheckedRow[Key];

// Column names become row keys or accessors. Other values keep their JSON
// type, with readonly arrays so callers can also pass literal tuples.
type Prop<Row, Value> = Value extends keyof CheckedRow
  ? RowField<Row, Cell<Value>>
  : Value extends readonly unknown[]
    ? Readonly<Value>
    : Value;

export type SharedProps<Row, Props, Overrides = unknown> = {
  [Key in keyof Props]: Key extends keyof Overrides
    ? Overrides[Key]
    : Key extends 'rows'
      ? readonly Row[]
      : MetricFormat extends Props[Key]
        ? ChartValueFormat
        : Prop<Row, Props[Key]>;
};
