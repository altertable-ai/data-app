import type { DateTimeRangeInput } from '@altertable/data-app/contract';
import type { DateFormat, MetricFormat } from '@altertable/data-app/format';
import {
  assertAuthoring,
  type DisplayedSnapshot,
  type MetricValues,
} from '@altertable/data-app/internal';
import { createElement, type ReactNode } from 'react';

import {
  defineActions,
  type ActionBuilder,
  type ExplorationActions,
  type ActionDeclaration,
} from './actions.ts';
import {
  parseDetailInput,
  DetailRecords,
  DetailView,
  type DetailNavigation,
} from './details.tsx';
import type { FilterColumn } from './exploration.ts';
import { assertSourceOwner } from './source-owner.ts';
import type {
  CsvCell,
  CsvTable,
  CsvExportSource,
  CsvTableSource,
} from './ui/csv-export.ts';
import type { EvidenceDeclaration, GlossaryEntry } from './ui/data-context.ts';
import { DateDisplay } from './ui/DateDisplay.tsx';
import type { MetricDefinition } from './ui/metric.ts';
import type { EmptyContent } from './ui/presentation.ts';
import type { TableCellState, TableWidgetColumn } from './ui/TableWidget.tsx';
import type { WidgetEvidence } from './ui/WidgetEvidence.ts';

/** A view's displayed data and input, or its loading state; widgets and bindings read it.
 * Pending filter values are never a source. */
export type ViewSource<Data, Input> =
  | { loading: true }
  | { loading?: false; data: Data; input: Input };
type SourceReading<Source, Value> = Source extends { loading: true }
  ? { loading: true }
  : { loading: false; value: Value };

function readSource<Data, Input, Value, Source extends ViewSource<Data, Input>>(
  source: Source,
  select: (data: Data, input: Input) => Value
): SourceReading<Source, Value> {
  // The generic return preserves a ready snapshot's value.
  return (
    source.loading
      ? { loading: true }
      : { loading: false, value: select(source.data, source.input) }
  ) as SourceReading<Source, Value>;
}

/** How a number column draws beside its values, as charts do. */
type DatasetNumberDisplay<Row> = {
  /** Draws each value as a bar behind it, against the column's largest value. */
  bar?: boolean;
  /** Adds the column's sum or average over every row that matches the search
   * and filters, across pages, to a footer row. */
  total?: 'sum' | 'average';
  /** The value in the comparison period, to show the change beside each value. */
  previous?: (row: Row) => number | null | undefined;
  /** Which way the change is good news; without it, changes stay neutral. */
  favorableDirection?: 'up' | 'down';
};

/** Number display options are for columns with a metric format. */
type NoNumberDisplay = {
  [Key in keyof DatasetNumberDisplay<unknown>]?: never;
};

/** A text column whose values name categories, such as plans or regions. */
type CategoryFormat = { kind: 'category' };

/** What every column can say about itself, whatever its values. */
type DatasetColumnBase<Row> = {
  label?: string;
  /** The glossary entry that defines the column: its header shows the definition. */
  glossaryId?: string;
  /** The filter this column's values narrow. In the widget's Explore panel, people drill
   * into a row by it. A date filter takes the calendar day, such as `2026-03-09`. */
  filter?: string;
  /** A `low` column hides first when the table is narrow; its header menu shows it again. */
  priority?: 'low';
  /** The view's search reads this column, so its cells mark the search's terms.
   * Without any such column, every column marks them. */
  search?: boolean;
  /** Draws the cell in place of the formatted value, such as a link or an icon.
   * Mark the search's terms in text it draws with `cell.mark`. Copies, CSV,
   * sorting, and filters keep the value. */
  cell?: (row: Row, cell: TableCellState) => ReactNode;
};

/** Keys supply IDs; accessors supply raw CSV values. Formats affect display only.
 * A column named after a row field reads that field; set `value` for computed columns. */
export type DatasetColumn<Row> = DatasetColumnBase<Row> &
  (
    | ({
        value: (row: Row) => CsvCell;
        /** `{ kind: 'category' }` marks each value in its chart color. */
        format?: CategoryFormat;
      } & NoNumberDisplay)
    | ({
        value: (row: Row) => number | null | undefined;
        format: MetricFormat;
      } & DatasetNumberDisplay<Row>)
    | ({
        value: (row: Row) => string | number | null | undefined;
        format: Extract<DateFormat, { kind: 'dateTime' }>;
      } & NoNumberDisplay)
    | ({
        value: (row: Row) => string | null | undefined;
        format: Extract<DateFormat, { kind: 'date' }>;
      } & NoNumberDisplay)
  );

/** A column that reads the row field named by its key. */
type DatasetFieldColumn<Row> = DatasetColumnBase<Row> & { value?: never } & (
    | ({ format: MetricFormat } & DatasetNumberDisplay<Row>)
    | ({ format?: DateFormat | CategoryFormat } & NoNumberDisplay)
  );

/** The field values a format can display. */
type FormattedField<Format> = Format extends { kind: 'date' }
  ? string | null | undefined
  : Format extends { kind: 'dateTime' }
    ? string | number | null | undefined
    : Format extends MetricFormat
      ? number | null | undefined
      : CsvCell;

/** Checks columns without `value`: the key must name a row field its format can display.
 * A failed check asks for the explicit accessor. TypeScript cannot run this check when
 * the same dataset declares inline accessors; a misnamed column then shows missing values. */
export type DatasetColumns<Row, Columns> = string extends keyof Columns
  ? unknown
  : {
      [Key in keyof Columns]: Columns[Key] extends { value: object }
        ? unknown
        : FormattedField<
              Columns[Key] extends { format: infer Format } ? Format : undefined
            > extends infer Field
          ? Key extends keyof Row
            ? [Row[Key]] extends [Field]
              ? unknown
              : { value: (row: Row) => Field }
            : { value: (row: Row) => Field }
          : never;
    };

/** The rows of an operation that returns them directly. */
export type DatasetRows<Data> = Data extends readonly (infer Row)[]
  ? Row
  : never;

/** `select` is required unless the operation returns the rows themselves. */
export type DatasetSelect<Data, Input, Row> = Data extends readonly unknown[]
  ? unknown
  : { select: (data: Data, input: Input) => readonly Row[] };

export type DatasetDefinition<Data, Input, Row, Evidence = WidgetEvidence> = {
  name: string;
  /** Rows to bind. Omit when the operation returns the rows themselves. */
  select?: (data: Data, input: Input) => readonly Row[];
  columns: Record<
    string,
    DatasetColumn<NoInfer<Row>> | DatasetFieldColumn<NoInfer<Row>>
  >;
  rowKey: (row: NoInfer<Row>) => string | number;
  evidence: Evidence;
  emptyFallback?: EmptyContent;
};

/** Authoring references are registered by the owning view. */
export type DatasetDeclaration<Data, Input, Row> = DatasetDefinition<
  Data,
  Input,
  Row,
  EvidenceDeclaration
>;

/** View ownership for metrics and datasets. */
export class RegisteredBinding {
  #owner?: object;
  constructor(owner?: object) {
    this.#owner = owner;
  }
  /** @internal */
  static owner(binding: RegisteredBinding): object | undefined {
    return binding.#owner;
  }
  protected assertSource(source: object) {
    if (this.#owner) assertSourceOwner(this.#owner, source);
  }
}

declare const viewTypes: unique symbol;

export class ExportDataset<Data, Input> extends RegisteredBinding {
  /** The data and input of the view that owns this dataset, for ownership checks. */
  declare readonly [viewTypes]?: (source: ViewSource<Data, Input>) => void;
  #csv: (snapshot: DisplayedSnapshot<Data, Input>) => CsvTable;
  constructor(
    readonly name: string,
    csv: (snapshot: DisplayedSnapshot<Data, Input>) => CsvTable,
    owner?: object
  ) {
    super(owner);
    this.#csv = csv;
  }
  static csv<Data, Input>(
    dataset: ExportDataset<Data, Input>,
    snapshot: DisplayedSnapshot<Data, Input>
  ) {
    dataset.assertSource(snapshot);
    return dataset.#csv(snapshot);
  }
}

/** How a dataset's rows split a glossary term's number. */
export type Breakdown = {
  /** The dataset's name, which identifies it. */
  name: string;
  /** What the rows are, such as "Country". */
  label: string;
  /** The filter a row narrows. */
  filter?: string;
  /** What its numbers are, such as "Orders". */
  measure: string;
  format: MetricFormat;
  /** Whether it can say what changed: a column gives the comparison period's values. */
  compares: boolean;
  parts: (source: ViewSource<never, never>) => readonly BreakdownPart[];
};
export type BreakdownPart = {
  id: string;
  member: unknown;
  /** The column's own text for it, such as a name where the member is an ID. */
  name?: string;
  /** Null where nothing was measured, as for an average over no rows. */
  current: number | null;
  /** Null where the comparison period measured nothing. */
  previous?: number | null;
};

export class Dataset<Data, Input, Row> extends ExportDataset<Data, Input> {
  readonly evidence: WidgetEvidence;
  #select: (data: Data, input: Input) => readonly Row[];
  #filterColumns: readonly FilterColumn<Row>[];
  #breakdown: (term: string) => Breakdown | undefined;
  #table: {
    title: string;
    columns: [TableWidgetColumn<Row>, ...TableWidgetColumn<Row>[]];
    rowKey: (row: Row) => string | number;
    evidence: WidgetEvidence;
    emptyFallback: EmptyContent;
    /** The columns the view's search reads, when any declares it. */
    searchColumns: readonly string[] | undefined;
  };
  constructor(
    definition: DatasetDefinition<Data, Input, Row>,
    owner?: object,
    timeZone?: string,
    glossary?: Readonly<Record<string, GlossaryEntry>>
  ) {
    assertAuthoring(!!definition.name.trim(), 'A dataset needs a name.');
    const ids = Object.keys(definition.columns);
    assertAuthoring(
      ids.length > 0 && ids.every(id => !!id.trim()),
      'A dataset needs nonempty column IDs.'
    );
    const { rowKey } = definition;
    const select =
      definition.select ??
      ((data: Data) => {
        assertAuthoring(
          Array.isArray(data),
          `Dataset ${definition.name} needs \`select\` because its operation does not return rows.`
        );
        return data as readonly Row[];
      });
    const fields = Object.entries(definition.columns).map(([id, column]) => ({
      ...column,
      id,
      // An absent optional field is a missing value, as with an explicit accessor.
      value:
        column.value ?? ((row: Row) => (row as Record<string, CsvCell>)[id]),
      label:
        column.label?.trim() ||
        id
          .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
          .replace(/[_-]+/g, ' ')
          .trim()
          .toLowerCase()
          .replace(/^./u, letter => letter.toUpperCase()) ||
        id,
    }));
    const columns = fields.map((column): TableWidgetColumn<Row> => {
      const { format, glossaryId } = column;
      const entry =
        glossaryId === undefined ? undefined : glossary?.[glossaryId];
      assertAuthoring(
        glossaryId === undefined || entry,
        `Unknown glossary entry for column ${column.id}: ${glossaryId}.`
      );
      const shared = {
        id: column.id,
        label: column.label,
        description: entry?.definition,
        priority: column.priority,
        cell: column.cell,
      };
      if (format?.kind === 'date' || format?.kind === 'dateTime') {
        const dateFormat =
          format.kind === 'dateTime'
            ? { ...format, timeZone: format.timeZone ?? timeZone }
            : format;
        return {
          ...shared,
          type: 'datetime',
          value: row => column.value(row) as string | number | null,
          // Copies and readings use the format; the cell adds exact-time details.
          valueFormat: dateFormat,
          cell:
            column.cell ??
            ((row, cell) =>
              createElement(
                DateDisplay,
                {
                  value: column.value(row) as
                    | string
                    | number
                    | null
                    | undefined,
                  format: dateFormat,
                },
                cell.text ? cell.mark(cell.text) : undefined
              )),
        };
      }
      if (format && format.kind !== 'category') {
        const display = column as DatasetNumberDisplay<Row>;
        return {
          ...shared,
          type: 'number',
          value: row => column.value(row) as number | null | undefined,
          valueFormat: format,
          bar: display.bar,
          total: display.total,
          previous: display.previous,
          favorableDirection: display.favorableDirection,
        };
      }
      return {
        ...shared,
        value: column.value,
        category: format?.kind === 'category',
      };
    }) as [TableWidgetColumn<Row>, ...TableWidgetColumn<Row>[]];
    const searchColumns = fields
      .filter(column => column.search)
      .map(column => column.id);

    super(
      definition.name,
      snapshot => ({
        name: definition.name,
        columns: fields.map(column => column.label),
        rows: select(snapshot.data, snapshot.input).map(row =>
          fields.map(column => column.value(row))
        ),
      }),
      owner
    );
    this.evidence = definition.evidence;
    this.#select = select;
    this.#filterColumns = fields.flatMap(({ filter, value, cell }) =>
      filter === undefined ? [] : [{ filter, value, name: cellText(cell) }]
    );
    this.#breakdown = term => {
      const measure = fields.find(column => column.glossaryId === term);
      if (!measure) return undefined;
      const others = fields.filter(column => column !== measure);
      const drilled = others.filter(({ filter }) => filter !== undefined);
      const [member, ...more] = drilled.length
        ? drilled
        : others.filter(({ format }) => !format || format.kind === 'category');
      assertAuthoring(
        member && more.length === 0,
        member
          ? `Dataset ${definition.name} is in \`explore\`, so its rows must split by one column, not ${[member, ...more].map(({ id }) => id).join(', ')}. Give only that column a \`filter\`, and numbers a \`format\`.`
          : `Dataset ${definition.name} is in \`explore\`, so it needs a column that names what each row is.`
      );
      const { previous } = measure as DatasetNumberDisplay<Row>;
      return {
        name: definition.name,
        label: member.label,
        filter: member.filter,
        measure: measure.label,
        format: (measure.format as MetricFormat | undefined) ?? {
          kind: 'count',
        },
        compares: !!previous,
        parts: source => {
          const reading = this.read(source as ViewSource<Data, Input>);
          if (reading.loading) return [];
          return reading.value.map(row => ({
            id: String(rowKey(row)),
            member: member.value(row),
            name: cellText(member.cell)(row),
            current: numberOrNull(measure.value(row)),
            previous: previous && (previous(row) ?? null),
          }));
        },
      };
    };
    this.#table = {
      title: definition.name,
      columns,
      rowKey,
      evidence: definition.evidence,
      emptyFallback: definition.emptyFallback ?? { title: 'No results' },
      searchColumns: searchColumns.length ? searchColumns : undefined,
    };
  }
  actions<const Actions extends Record<string, ActionDeclaration<Row, Input>>>(
    build: (action: ActionBuilder<Row, Input>) => Actions,
    options?: { primary?: keyof Actions & string }
  ): ExplorationActions<Row, Input> {
    return defineActions(this, build, options);
  }
  read = <Source extends ViewSource<Data, Input>>(source: Source) => {
    this.assertSource(source);
    return readSource<Data, Input, readonly Row[], Source>(
      source,
      this.#select
    );
  };
  static table<Data, Input, Row>(
    dataset: Dataset<Data, Input, Row>,
    source: ViewSource<Data, Input>
  ) {
    return { ...dataset.#table, reading: dataset.read(source) };
  }
  /** How its rows split a term's number, when a column measures that term. */
  static breakdown(
    dataset: ExportDataset<never, never>,
    term: string
  ): Breakdown | undefined {
    return dataset instanceof Dataset ? dataset.#breakdown(term) : undefined;
  }
  static filterColumns<Data, Input, Row>(dataset: Dataset<Data, Input, Row>) {
    return dataset.#filterColumns;
  }
}

/** What a column's own `cell` writes, when that is plain text. */
function cellText<Row>(cell: DatasetColumnBase<Row>['cell']) {
  return (row: Row): string | undefined => {
    const drawn = cell?.(row, { text: '', mark: text => text });
    return typeof drawn === 'string' && drawn ? drawn : undefined;
  };
}

function numberOrNull(value: CsvCell): number | null {
  return value === null || value === undefined ? null : Number(value);
}

export class Metric<Data, Input> extends RegisteredBinding {
  #select: (data: Data, input: Input) => MetricValues;
  #date?: (input: Input) => DateTimeRangeInput | undefined;
  constructor(
    readonly definition: MetricDefinition,
    select: (data: Data, input: Input) => MetricValues,
    date?: (input: Input) => DateTimeRangeInput | undefined,
    owner?: object
  ) {
    super(owner);
    this.#select = select;
    this.#date = date;
  }
  read = <Source extends ViewSource<Data, Input>>(source: Source) => {
    this.assertSource(source);
    return readSource<
      Data,
      Input,
      MetricValues & {
        period?: DateTimeRangeInput;
      },
      Source
    >(source, (data, input) => {
      const values = this.#select(data, input);
      assertAuthoring(
        values.previous === undefined || this.#date,
        'Metric comparisons require a view date binding.'
      );
      return { ...values, period: this.#date?.(input) };
    });
  };
  /** Show the records behind this metric. `input` returns the destination's own
   * fields and any filter it narrows; its other filters carry over from the displayed scope. */
  records<DetailData, DetailInput, Own>(options: {
    target: DetailView<DetailData, DetailInput, Own>;
    input: (displayedInput: Input) => Own & Partial<DetailInput>;
  }) {
    return new MetricRecords(
      this,
      options.target,
      (displayed: Input) =>
        DetailView.inputFrom(
          options.target,
          options.input(displayed),
          displayed
        ) as DetailInput
    );
  }
  actions<const Actions extends Record<string, ActionDeclaration<void, Input>>>(
    build: (action: ActionBuilder<void, Input>) => Actions,
    options?: { primary?: keyof Actions & string }
  ): ExplorationActions<void, Input> {
    return defineActions(this, build, options);
  }
}

/** A metric-owned record destination. It can only render from that metric's displayed source. */
export class MetricRecords<Data, Input, DetailData, DetailInput> {
  #metric: Metric<Data, Input>;
  #target: DetailView<DetailData, DetailInput, unknown>;
  #input: (displayedInput: Input) => DetailInput;
  constructor(
    metric: Metric<Data, Input>,
    target: DetailView<DetailData, DetailInput, unknown>,
    input: (displayedInput: Input) => DetailInput
  ) {
    this.#metric = metric;
    this.#target = target;
    this.#input = input;
  }
  render(source: ViewSource<Data, Input>, navigation?: DetailNavigation) {
    this.#metric.read(source);
    if (source.loading) return undefined;
    const input = parseDetailInput(this.#target, this.#input(source.input));
    return {
      scope: this.#target.definition.describeInput(input),
      content: createElement(DetailRecords, {
        content: DetailView.content(this.#target),
        input,
        navigation,
      }),
    };
  }
  static render<Data, Input, DetailData, DetailInput>(
    records: MetricRecords<Data, Input, DetailData, DetailInput>,
    metric: Metric<Data, Input>,
    source: ViewSource<Data, Input>,
    navigation?: DetailNavigation
  ) {
    assertAuthoring(
      records.#metric === metric,
      'Metric records must belong to the metric rendered by this widget.'
    );
    return records.render(source, navigation);
  }
}
type DisplayedTable = {
  dataset: ExportDataset<never, never>;
  snapshot: DisplayedSnapshot<never, never>;
};

/** Export each dataset from the displayed snapshot of the view that owns it. */
export function exportDatasets({
  tables,
  scope,
  appTitle,
}: {
  tables: readonly DisplayedTable[];
  scope: string;
  appTitle: string;
}): CsvExportSource {
  const [first, ...rest] = tables;
  assertAuthoring(first, 'An export needs at least one dataset.');
  const name = rest.length ? appTitle : first.dataset.name;
  const filename =
    `${name}-${scope}`
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 200) || 'data';
  function csv({ dataset, snapshot }: DisplayedTable): CsvTableSource {
    // Menus and host actions need only names. Keep the displayed snapshot and
    // materialize each selected table once, when a download reads its cells.
    let table: CsvTable | undefined;
    return {
      name: dataset.name,
      read() {
        return (table ??= ExportDataset.csv(dataset, snapshot));
      },
    };
  }
  return { filename, tables: [csv(first), ...rest.map(csv)] };
}
