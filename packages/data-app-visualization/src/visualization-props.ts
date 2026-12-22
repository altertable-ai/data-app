import type { MetricFormat } from '@altertable/data-app/format';
import type { ReactNode } from 'react';

import type { ChartXValue } from './chart-keys.ts';
import type { Column, RowField } from './row-field.ts';
import type { parseVisualization } from './spec.ts';

type Parsed = ReturnType<typeof parseVisualization>;
type CheckedRow = Parsed['rows'][number];
export type SpecProps<Type extends Parsed['spec']['type']> = {
  /** Rows to draw, in display order except on time axes. */
  rows: Parsed['rows'];
} & Omit<Extract<Parsed['spec'], { type: Type }>, 'type'>;

type ChartSeriesSpec = SpecProps<'chart'>['series'];
type SeriesSpec = Extract<ChartSeriesSpec, readonly unknown[]>[number];
export type ChartMark = NonNullable<SeriesSpec['mark']>;

/** How a chart formats values: a metric format, or a function for other units. */
export type ChartValueFormat = MetricFormat | ((value: number) => string);

/** A value label drawn on the plot: the lowest, highest, or latest value. */
export type ChartCallout = NonNullable<SeriesSpec['callouts']>[number];

/** One measure, read from each row and drawn as a line, filled area, or bars. */
export type ChartSeries<Row> = SharedProps<Row, SeriesSpec>;

/** One measure split into a series per group, for rows with one group each. */
export type ChartGroupedSeries<Row> = SharedProps<
  Row,
  Exclude<ChartSeriesSpec, readonly unknown[]>
>;

type Cell<Key extends keyof CheckedRow> =
  Key extends Column<'label'>
    ? ReactNode
    : Key extends Column<'x'>
      ? ChartXValue
      : Key extends Column<'position' | 'date'>
        ? Date | number
        : CheckedRow[Key] extends readonly string[]
          ? readonly string[]
          : Key extends Column<'value' | 'moment'>
            ?
                | CheckedRow[Key]
                | Date
                | (Key extends Column<'moment'> ? number : never)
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
