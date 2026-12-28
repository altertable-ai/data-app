/** What a table's columns say: how each one reads, formats, and draws its rows. */
import {
  formatDate,
  formatDateTime,
  parseDateTime,
} from '@altertable/data-app/format';
import type { CSSProperties, ReactNode } from 'react';

import { changeOf, type Change } from './change.ts';
import { formatterFor } from './chart-model.ts';
import { calendarDay } from './chart-time.ts';
import { withUnit } from './chart-unit.ts';
import { chartColor } from './chartColor.ts';
import { nodeText } from './node-text.ts';
import { fieldReader, type RowField } from './row-field.ts';
import {
  textKey,
  type TableCellValue,
  type TableColumnKind,
} from './table-values.ts';
import { fromZoneClock, toZoneClock } from './time-zone.ts';
import type { SharedProps, SpecProps } from './visualization-props.ts';

type ColumnSpec = SpecProps<'table'>['columns'][number];

type TableColumnProps<Row, Spec extends ColumnSpec> = SharedProps<
  Row,
  Spec,
  { description?: ReactNode }
> & {
  /** Header content when it needs more than the label, such as an icon. */
  header?: ReactNode;
  /** Draws a cell's content; defaults to the formatted value. Bars and changes
   * still frame it, and copies still read the value. */
  cell?: (row: Row, cell: TableCellState) => ReactNode;
};

/** What a custom cell receives beside its row. */
export type TableCellState = {
  /** The value as the table writes it: formatted, without a unit; '' when missing. */
  text: string;
  /** Returns text the cell draws with the table's `highlight` marks, such as a
   * search's terms, so custom cells mark matches the way default ones do. */
  mark: (text: string) => ReactNode;
};

/** Text, the default: sorts in the reader's language, with embedded numbers in order. */
export type TableTextColumn<Row> = Omit<
  TableColumnProps<Row, Extract<ColumnSpec, { type?: 'text' }>>,
  'value'
> & {
  /** The value to show, sort, and copy. Without it, the column shows `cell` and
   * cannot be sorted. */
  value?: RowField<Row, TableCellValue>;
};

export type TableNumberColumn<Row> = TableColumnProps<
  Row,
  Extract<ColumnSpec, { type: 'number' }>
>;

/** Instants, or calendar dates as `YYYY-MM-DD`, shown in `timeZone`. */
export type TableDateTimeColumn<Row> = TableColumnProps<
  Row,
  Extract<ColumnSpec, { type: 'datetime' }>
>;

export type TableColumn<Row> =
  | TableTextColumn<Row>
  | TableNumberColumn<Row>
  | TableDateTimeColumn<Row>;

export type PreparedColumn<Row> = {
  id: string;
  label: string;
  header: ReactNode;
  description: ReactNode;
  priority: 'low' | undefined;
  kind: TableColumnKind;
  dataType: 'number' | 'datetime' | undefined;
  read: ((row: Row) => TableCellValue) | undefined;
  /** The value as copied: formatted, without a unit. */
  text: (row: Row) => string;
  /** The value as read aloud and in summaries: with its unit. */
  reading: (row: Row) => string;
  content: (row: Row) => ReactNode;
  /** The key linked charts know the row by. */
  linkKey: (row: Row) => string | number | undefined;
  total: 'sum' | 'average' | undefined;
  totalText: string;
};

/** Rows read to line up a number column. The slots are minimums, so a wider
 * value in a later row still fits. */
const SLOT_SAMPLE_ROWS = 200;

/** Readers, formatters, bar scales, and totals for each column, once per rows. */
export function prepareColumns<Row>(
  columns: readonly TableColumn<Row>[],
  rows: readonly Row[],
  {
    timeZone,
    locale,
    highlight,
  }: {
    timeZone: string;
    locale: string;
    highlight: ((text: string, column: string) => ReactNode) | undefined;
  }
): PreparedColumn<Row>[] {
  return columns.map(column => {
    const header = column.header ?? column.label;
    const shared = {
      id: column.id,
      label: column.label,
      header,
      description: column.description,
      priority: column.priority,
    };
    function mark(text: string): ReactNode {
      return text && highlight ? highlight(text, column.id) : text;
    }
    if (column.type === 'number') {
      const read = fieldReader(column.value);
      const previous = column.previous && fieldReader(column.previous);
      const format = formatterFor(column.valueFormat);
      const { favorableDirection } = column;
      function valueOf(row: Row) {
        const value = read(row);
        return typeof value === 'number' && Number.isFinite(value)
          ? value
          : null;
      }
      let max = 0;
      let sum = 0;
      let counted = 0;
      for (const row of rows) {
        const value = valueOf(row);
        if (value === null) continue;
        max = Math.max(max, Math.abs(value));
        sum += value;
        counted++;
      }
      // Rows without a value add nothing, and a column without any has no total.
      const total =
        counted === 0
          ? null
          : column.total === 'sum'
            ? sum
            : column.total === 'average'
              ? sum / counted
              : null;
      function text(row: Row) {
        const value = valueOf(row);
        return value === null ? '' : format(value);
      }
      function changeIn(row: Row) {
        const value = valueOf(row);
        return previous && value !== null
          ? changeOf(value, previous(row), favorableDirection)
          : undefined;
      }
      // Bars and changes sit before the value, so they line up across rows only
      // when what follows them is equally wide.
      let valueSlot = 0;
      let changeSlot = 0;
      if (column.bar || previous)
        for (const row of rows.slice(0, SLOT_SAMPLE_ROWS)) {
          if (!column.cell) valueSlot = Math.max(valueSlot, text(row).length);
          changeSlot = Math.max(changeSlot, changeIn(row)?.text.length ?? 0);
        }
      return {
        ...shared,
        kind: 'number',
        dataType: 'number',
        read,
        text,
        reading(row) {
          const value = valueOf(row);
          if (value === null) return 'No value';
          return column.unit
            ? withUnit(format(value), value, column.unit)
            : format(value);
        },
        content(row) {
          const value = valueOf(row);
          return (
            <NumberCell
              text={
                column.cell
                  ? column.cell(row, { text: text(row), mark })
                  : mark(text(row))
              }
              missing={value === null && !column.cell}
              zero={value === 0}
              bar={
                column.bar && value !== null && max > 0
                  ? { fill: (Math.abs(value) / max) * 100, negative: value < 0 }
                  : undefined
              }
              change={changeIn(row)}
              valueSlot={valueSlot}
              changeSlot={changeSlot}
            />
          );
        },
        linkKey: row => valueOf(row) ?? undefined,
        total: column.total,
        totalText: total === null ? '' : format(total),
      } satisfies PreparedColumn<Row>;
    }
    if (column.type === 'datetime') {
      const read = fieldReader(column.value);
      const { valueFormat } = column;
      function text(row: Row) {
        const value = read(row);
        if (value === null || value === undefined) return '';
        const day =
          valueFormat?.kind === 'date' ||
          (!valueFormat &&
            typeof value === 'string' &&
            calendarDay.test(value));
        return day
          ? formatDate(dayOf(value, timeZone), {
              locale,
              ...valueFormat,
              missing: '',
            })
          : formatDateTime(value, {
              timeZone,
              locale,
              ...valueFormat,
              missing: '',
            });
      }
      return {
        ...shared,
        kind: 'datetime',
        dataType: 'datetime',
        read,
        text,
        reading: row => text(row) || 'No value',
        content(row) {
          if (column.cell) return column.cell(row, { text: text(row), mark });
          const value = text(row);
          return value ? (
            <time dateTime={isoOf(read(row))}>{mark(value)}</time>
          ) : (
            (valueFormat?.missing ?? <Missing />)
          );
        },
        linkKey(row) {
          const value = read(row);
          if (value === null || value === undefined) return undefined;
          const time =
            typeof value === 'string' && calendarDay.test(value)
              ? fromZoneClock(Date.parse(`${value}T00:00:00Z`), timeZone)
              : new Date(value).getTime();
          return Number.isFinite(time) ? time : undefined;
        },
        total: undefined,
        totalText: '',
      } satisfies PreparedColumn<Row>;
    }
    const read =
      column.value === undefined ? undefined : fieldReader(column.value);
    function text(row: Row) {
      if (!read)
        return column.cell
          ? nodeText(column.cell(row, { text: '', mark }))
          : '';
      return textKey(read(row));
    }
    return {
      ...shared,
      kind: 'text',
      dataType: undefined,
      read,
      text,
      reading: row => text(row) || 'No value',
      content(row) {
        if (column.cell) return column.cell(row, { text: text(row), mark });
        const value = text(row);
        if (!value) return <Missing />;
        return column.category ? (
          <span
            className="altertable-table-category"
            style={
              {
                '--atbl-internal-table-category': chartColor(value),
              } as CSSProperties
            }
          >
            {mark(value)}
          </span>
        ) : (
          mark(value)
        );
      },
      linkKey: row => text(row) || undefined,
      total: undefined,
      totalText: '',
    } satisfies PreparedColumn<Row>;
  });
}

function isoOf(value: TableCellValue): string | undefined {
  if (typeof value === 'string') return value;
  if (value instanceof Date || typeof value === 'number') {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
  }
  return undefined;
}

/** A missing value reads as missing, never as blank or zero. */
export function Missing() {
  return (
    <span className="altertable-table-missing">
      <span aria-hidden="true">—</span>
      <span className="altertable-sr-only">No value</span>
    </span>
  );
}

type NumberCellProps = {
  text: ReactNode;
  missing: boolean;
  zero: boolean;
  bar: { fill: number; negative: boolean } | undefined;
  change: Change | undefined;
  /** Characters to reserve for the value and the change; 0 reserves none. */
  valueSlot: number;
  changeSlot: number;
};

function NumberCell({
  text,
  missing,
  zero,
  bar,
  change,
  valueSlot,
  changeSlot,
}: NumberCellProps) {
  const value = missing ? (
    <Missing />
  ) : zero ? (
    <span className="altertable-table-zero">{text}</span>
  ) : (
    text
  );
  // Most cells are only a value: plain text keeps long tables light.
  if (!bar && !change && !valueSlot && !changeSlot) return value;
  return (
    <span className="altertable-table-number">
      {bar && (
        <span aria-hidden="true" className="altertable-table-bar">
          <span
            data-negative={bar.negative || undefined}
            style={{ width: `${bar.fill}%` }}
          />
        </span>
      )}
      {(change || changeSlot > 0) && (
        <span
          className="altertable-table-change"
          data-tone={change?.tone}
          // A percent sign is wider than a digit.
          style={{ minWidth: `${changeSlot + 1}ch` }}
        >
          {change && (
            <>
              <span className="altertable-sr-only">change </span>
              {change.text}
            </>
          )}
        </span>
      )}
      <span
        className="altertable-table-value"
        style={valueSlot ? { minWidth: `${valueSlot}ch` } : undefined}
      >
        {value}
      </span>
    </span>
  );
}

/** The calendar day of a value: its own, or the one its instant falls on in the zone. */
function dayOf(value: Date | number | string, timeZone: string): string | null {
  if (typeof value === 'string' && calendarDay.test(value)) return value;
  const time = parseDateTime(value)?.getTime();
  if (time === undefined) return null;
  return new Date(toZoneClock(time, timeZone)).toISOString().slice(0, 10);
}
