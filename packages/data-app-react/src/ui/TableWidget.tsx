import { Skeleton } from '@altertable/data-app-visualization';
import { Button } from '@altertable/data-app-visualization/internal';
import { classNames } from '@altertable/data-app-visualization/internal';
import {
  useAuthoringWarning,
  useShownItems,
} from '@altertable/data-app-visualization/internal';
import { AppIcon } from '@altertable/data-app-visualization/internal';
import { Tooltip } from '@altertable/data-app-visualization/internal';
import { formatCount, pluralize } from '@altertable/data-app/format';
import {
  assertAuthoring,
  type DataReading,
} from '@altertable/data-app/internal';
import { useMergeRefs } from '@floating-ui/react';
import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type ComponentProps,
  type RefObject,
} from 'react';

import { useDateFormatting } from '../date-formatting.ts';
import {
  DataTableEmptyRow,
  DataTableSearchField,
  type DataTableSearch,
} from './DataTable.tsx';
import { type EmptyContent } from './presentation.ts';
import { type WidgetStatus } from './RequestHint.tsx';
import {
  createSearchItems,
  type SearchHit,
  type SearchItemsOptions,
} from './searchItems.ts';
import {
  compareRows,
  isActiveFilter,
  matchesFilter,
  normalizeColumn,
  summarizeColumn,
  type ColumnValues,
  type TableCellValue,
  type TableColumnFilter,
  type TableColumnKind,
  type TableFilters,
  type TableSort,
} from './table-data.ts';
import { describeFilter, TableColumnHeader } from './TableColumnHeader.tsx';
import { VisualizationWidget } from './VisualizationWidget.tsx';
import { type WidgetEvidence } from './WidgetEvidence.ts';

export type {
  TableCellValue,
  TableColumnFilter,
  TableFilters,
  TableSort,
  TableSortDirection,
} from './table-data.ts';

export type TableWidgetColumn<Row> = {
  /** Stable, nonempty identity; unique within this table. */
  id: string;
  /** Visible header content. Its text names the column's sort and filter menu button. */
  header: ReactNode;
  /** Plain-text column name for sort and filter controls. Defaults to a string header, then the ID. */
  label?: string;
  type?: 'number' | 'datetime';
  /** Render this column's value for one row. The table owns its cell element and semantics. */
  cell: (row: Row, hit?: SearchHit<Row>) => ReactNode;
  /** Raw value that makes the column sortable and filterable. Number columns filter by range,
   * datetime columns by calendar day, and other columns by exact value. */
  value?: (row: Row) => TableCellValue;
};

export type TableWidgetSearch<Row> = Omit<DataTableSearch, 'itemCount'> &
  Pick<SearchItemsOptions<Row>, 'attributes' | 'mode' | 'fuzzyThreshold'>;

export type TableDisplayMode =
  | {
      /** Positive integer preview cap after search, filters, and sorting; disables
       * pagination. Other values fall back to pages of 10 rows and report an authoring
       * warning. */
      limit: number;
      pagination?: never;
    }
  | {
      /** Local pagination after search, filters, and sorting: 10 rows by default. false shows
       * all supplied rows in a scrolling table that renders only the rows near the viewport.
       * pageSize must be a positive integer; other values fall back to 10 and report an
       * authoring warning. Counts refer only to supplied rows.
       * The widget owns bottom-footer controls and shares the current page with inspection. */
      pagination?: { pageSize: number } | false;
      limit?: never;
    };

/** Sort and filter state is local by default. Pass the value and its handler to own it,
 * for example to keep it in the URL. */
type TableViewState = {
  /** Initial sort; omit to keep the supplied row order. */
  defaultSort?: TableSort;
  /** Controlled sort; null keeps the supplied row order. */
  sort?: TableSort | null;
  onSortChange?: (sort: TableSort | null) => void;
  defaultFilters?: TableFilters;
  /** Controlled column filters by column ID. */
  filters?: TableFilters;
  onFiltersChange?: (filters: TableFilters) => void;
};

type TableWidgetBaseProps<Row> = {
  title: ReactNode;
  headingLevel?: 2 | 3 | 4 | 5 | 6;
  annotationId?: string;
  /** Show the matching supplied-row count before pagination or limits. Defaults to true. */
  showCount?: boolean;
  /** Override the derived count, for example with a server total. Hidden when showCount is false or loading. */
  count?: number;
  /** Clear only filters affecting this dataset. Supply only while those filters are active; enables empty-result recovery. */
  onClearFilters?: () => void;
  description?: ReactNode;
  columns: readonly [TableWidgetColumn<Row>, ...TableWidgetColumn<Row>[]];
  /** Unique, nonempty row identity. Numeric keys must be finite; 1 and "1" collide.
   * Rows with blank or repeated keys are skipped and reported as diagnostic warnings. */
  rowKey: (row: Row) => string | number;
  status?: WidgetStatus;
  action?: ReactNode;
  evidence?: WidgetEvidence;
  search?: TableWidgetSearch<Row>;
  /** Valid result with no rows; the header remains visible. */
  emptyFallback: EmptyContent;
  /** No local search or column filter matches, or explicitly filtered results. Defaults to “No matching results” with recovery guidance. */
  noMatchesFallback?: EmptyContent;
} & TableDisplayMode &
  TableViewState &
  Omit<ComponentProps<'section'>, 'about' | 'title' | 'children'>;

/** Composes VisualizationWidget with a sortable, filterable table, search, and local pagination.
 * Columns own header and body semantics; the first column is the row header.
 * Use DataTable inside VisualizationWidget directly for custom table markup. */
export type TableWidgetProps<Row> = TableWidgetBaseProps<Row> &
  (
    | { rows: readonly Row[]; reading?: never; skeletonRows?: never }
    | {
        reading: DataReading<readonly Row[]>;
        rows?: never;
        skeletonRows?: number;
        evidence: WidgetEvidence;
      }
  );

/** Unpaginated tables taller than this scroll inside the widget with a sticky header. */
const SCROLL_AFTER_ROWS = 25;
/** Longer tables render only the rows near the visible scroll window. */
const VIRTUALIZE_AFTER_ROWS = 200;
const ESTIMATED_ROW_HEIGHT = 37;

function isCount(value: number) {
  return Number.isSafeInteger(value) && value >= 1;
}

export function TableWidget<Row>(supplied: TableWidgetProps<Row>) {
  const { pagination, limit, columns, title } = supplied;
  const pageSizeValid = !pagination || isCount(pagination.pageSize);
  const limitValid = limit === undefined || isCount(limit);
  useAuthoringWarning(
    typeof title === 'string' ? title : 'Table',
    [
      !pageSizeValid &&
        'TableWidget pagination.pageSize must be a positive integer; showing 10 rows per page.',
      !limitValid &&
        'TableWidget limit must be a positive integer; showing pages of 10 rows.',
    ]
      .filter(Boolean)
      .join(' ') || undefined
  );
  const props =
    pageSizeValid && limitValid
      ? supplied
      : ({
          ...supplied,
          pagination: pageSizeValid ? pagination : undefined,
          limit: undefined,
        } as TableWidgetProps<Row>);
  const columnIds = columns.map(column => column.id);
  assertAuthoring(
    columnIds.length > 0 &&
      columnIds.every(id => !!id.trim()) &&
      new Set(columnIds).size === columnIds.length,
    'TableWidget column IDs must be nonempty and unique.'
  );

  if (props.reading) {
    const { reading, skeletonRows, ...rest } = props;
    return (
      <TableWidgetContent
        {...rest}
        rows={reading.loading ? [] : reading.value}
        loading={reading.loading}
        skeletonRows={skeletonRows}
      />
    );
  }

  return <TableWidgetContent {...props} />;
}

function useControllable<Value>(
  value: Value | undefined,
  initial: Value,
  onChange: ((value: Value) => void) | undefined
) {
  const [local, setLocal] = useState(initial);
  const controlled = value !== undefined;
  return [
    controlled ? value : local,
    (next: Value) => {
      if (!controlled) setLocal(next);
      onChange?.(next);
    },
  ] as const;
}

// Fills each entry on first read; repeated reads return the same value, so
// render and later popover reads stay consistent for one memoized instance.
class LazyCache<Value> {
  readonly #values = new Map<string, Value>();

  get(key: string, compute: () => Value): Value {
    let value = this.#values.get(key);
    if (value === undefined) {
      value = compute();
      this.#values.set(key, value);
    }
    return value;
  }
}

function columnKind<Row>(column: TableWidgetColumn<Row>): TableColumnKind {
  return column.type ?? 'text';
}

function columnLabel<Row>(column: TableWidgetColumn<Row>) {
  return (
    column.label ??
    (typeof column.header === 'string' ? column.header : column.id)
  );
}

function TableWidgetContent<Row>({
  title,
  count,
  showCount = true,
  onClearFilters,
  description,
  columns,
  rows: suppliedRows,
  rowKey,
  action,
  evidence,
  search,
  limit,
  pagination,
  emptyFallback,
  noMatchesFallback,
  loading = false,
  skeletonRows,
  defaultSort,
  sort: sortProp,
  onSortChange,
  defaultFilters,
  filters: filtersProp,
  onFiltersChange,
  ...props
}: TableWidgetBaseProps<Row> & {
  rows: readonly Row[];
  loading?: boolean;
  skeletonRows?: number;
}) {
  const rows = useShownItems(
    typeof title === 'string' ? title : 'Table',
    'rows',
    suppliedRows,
    (row, unique) => {
      const key = rowKey(row);
      return typeof key === 'number' && !Number.isFinite(key)
        ? 'with a non-finite key'
        : unique(String(key));
    }
  );
  const rowKeys = useMemo(
    () => JSON.stringify(rows.map(row => String(rowKey(row)))),
    [rows, rowKey]
  );
  const [sort, setSort] = useControllable<TableSort | null>(
    sortProp,
    defaultSort ?? null,
    onSortChange
  );
  const [filters, setFilters] = useControllable<TableFilters>(
    filtersProp,
    defaultFilters ?? {},
    onFiltersChange
  );
  const { locale, timeZone } = useDateFormatting();
  const collator = useMemo(
    () => new Intl.Collator(locale, { numeric: true, sensitivity: 'base' }),
    [locale]
  );

  const attributes = search?.attributes;
  const searchRows = useMemo(() => createSearchItems(rows), [rows]);
  const searchValue = search?.value;
  const searchMode = search?.mode;
  const fuzzyThreshold = search?.fuzzyThreshold;
  const hits = useMemo(
    () =>
      attributes &&
      searchRows(searchValue ?? '', {
        attributes,
        mode: searchMode,
        fuzzyThreshold,
      }),
    [searchRows, attributes, searchValue, searchMode, fuzzyThreshold]
  );

  // Each column's values are normalized once per result, and only when used.
  const columnSignature = columns
    .map(column => `${column.id}:${column.type ?? ''}`)
    .join();
  const columnCache = useMemo(
    () => new LazyCache<ColumnValues>(),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the signature identifies the columns.
    [rows, timeZone, columnSignature]
  );
  function columnValues(
    column: TableWidgetColumn<Row>,
    value: (row: Row) => TableCellValue
  ) {
    return columnCache.get(column.id, () =>
      normalizeColumn(
        columnKind(column),
        rows.map(row => value(row)),
        timeZone
      )
    );
  }
  const rowIndex = useMemo(
    () => new Map(rows.map((row, index) => [row, index])),
    [rows]
  );

  const searched: readonly SearchHit<Row>[] =
    hits ?? rows.map(item => ({ item, score: 0, matches: {} }));
  const activeFilters = columns.flatMap(column => {
    const filter = filters[column.id];
    return column.value && isActiveFilter(filter)
      ? [{ column, filter, values: columnValues(column, column.value) }]
      : [];
  });
  const sortColumn = sort && columns.find(column => column.id === sort.column);
  const sortValues =
    sortColumn?.value && columnValues(sortColumn, sortColumn.value);
  let ordered = searched;
  if (activeFilters.length || sortValues) {
    // Normalized values are read by each row's position in `rows`.
    let positioned = searched.flatMap(hit => {
      const index = rowIndex.get(hit.item);
      return index === undefined ? [] : [{ hit, index }];
    });
    if (activeFilters.length) {
      positioned = positioned.filter(({ index }) =>
        activeFilters.every(({ filter, values }) =>
          matchesFilter(values, index, filter)
        )
      );
    }
    if (sort && sortValues) {
      positioned.sort((a, b) =>
        compareRows(sortValues, a.index, b.index, sort.direction, collator)
      );
    }
    ordered = positioned.map(({ hit }) => hit);
  }
  const matchCount = ordered.length;

  const pageSize =
    pagination === false || limit !== undefined
      ? null
      : (pagination?.pageSize ?? 10);
  // Any change to the rows, search, filters, sort, or page size returns to the first page.
  const viewKey = JSON.stringify([
    rowKeys,
    search?.value,
    filters,
    sort,
    pageSize,
  ]);
  const [pageState, setPageState] = useState({ page: 0, viewKey });
  if (pageState.viewKey !== viewKey) setPageState({ page: 0, viewKey });
  const pageCount = pageSize
    ? Math.max(1, Math.ceil(matchCount / pageSize))
    : 1;
  const page = Math.min(pageState.page, pageCount - 1);
  const start = pageSize ? page * pageSize : 0;
  const end = pageSize ? start + pageSize : Math.max(0, limit ?? matchCount);
  const visible = ordered.slice(start, end);

  function setColumnFilter(id: string, filter: TableColumnFilter | undefined) {
    const { [id]: _, ...rest } = filters;
    setFilters(filter ? { ...rest, [id]: filter } : rest);
  }

  const pager = pageSize && pageCount > 1 && (
    <nav className="altertable-table-pagination" aria-label="Table pages">
      <span className="altertable-table-pagination-range">
        {formatCount(start + 1)}–{formatCount(start + visible.length)} of{' '}
        {formatCount(matchCount)} {pluralize(matchCount, 'result')}
      </span>
      <span className="altertable-table-pagination-controls">
        <span>
          Page {page + 1} of {pageCount}
        </span>
        <Tooltip content="Previous page">
          <Button
            size="icon-compact"
            aria-label="Previous page"
            disabled={page === 0}
            onClick={() => setPageState({ page: page - 1, viewKey })}
          >
            <AppIcon name="previousMonth" size={16} />
          </Button>
        </Tooltip>
        <Tooltip content="Next page">
          <Button
            size="icon-compact"
            aria-label="Next page"
            disabled={page >= pageCount - 1}
            onClick={() => setPageState({ page: page + 1, viewKey })}
          >
            <AppIcon name="nextMonth" size={16} />
          </Button>
        </Tooltip>
      </span>
    </nav>
  );

  const headers = columns.map(column => {
    const label = columnLabel(column);
    const kind = columnKind(column);
    // Controls stay mounted while loading so the header keeps its geometry.
    const value = column.value;
    return (
      <TableColumnHeader
        key={column.id}
        label={label}
        header={column.header}
        kind={kind}
        dataType={column.type}
        sort={
          value
            ? {
                direction:
                  sort?.column === column.id ? sort.direction : undefined,
                onChange: direction =>
                  setSort(direction ? { column: column.id, direction } : null),
              }
            : undefined
        }
        filter={
          value
            ? {
                value: filters[column.id],
                summary: () =>
                  summarizeColumn(columnValues(column, value), collator),
                onChange: filter => setColumnFilter(column.id, filter),
              }
            : undefined
        }
      />
    );
  });
  const filterChips = activeFilters.length > 0 && (
    <ul className="altertable-table-filters" aria-label="Column filters">
      {activeFilters.map(({ column, filter }) => {
        const label = columnLabel(column);
        return (
          <li key={column.id} className="altertable-table-filter-chip">
            <span>
              <span className="altertable-table-filter-chip-label">
                {label}
              </span>{' '}
              {describeFilter(filter, locale)}
            </span>
            <button
              type="button"
              data-atbl-focus="ring"
              data-atbl-control="action"
              aria-label={`Remove ${label} filter`}
              onClick={() => setColumnFilter(column.id, undefined)}
            >
              <AppIcon name="close" size={14} />
            </button>
          </li>
        );
      })}
      {activeFilters.length > 1 && (
        <li>
          <Button variant="ghost" size="compact" onClick={() => setFilters({})}>
            Clear all
          </Button>
        </li>
      )}
    </ul>
  );

  return (
    <VisualizationWidget
      {...props}
      className={classNames('altertable-table-widget', props.className)}
      title={title}
      count={loading || !showCount ? undefined : (count ?? matchCount)}
      description={description}
      action={action}
      evidence={evidence}
      aria-busy={loading || props['aria-busy']}
      footer={pager}
      visual={
        <div className="altertable-table-widget-content">
          <TableWidgetTable
            columns={columns}
            headers={headers}
            filterChips={filterChips}
            visible={visible}
            rowKey={rowKey}
            rowCount={rows.length}
            searchCount={searched.length}
            matchCount={matchCount}
            search={search}
            emptyFallback={emptyFallback}
            noMatchesFallback={noMatchesFallback}
            onClearFilters={onClearFilters}
            onClearColumnFilters={
              activeFilters.length ? () => setFilters({}) : undefined
            }
            scrolling={!pageSize && visible.length > SCROLL_AFTER_ROWS}
            loading={loading}
            skeletonRows={
              skeletonRows ??
              limit ??
              (pagination ? pagination.pageSize : undefined) ??
              5
            }
          />
        </div>
      }
    />
  );
}

type RowWindow = { start: number; end: number; rowHeight: number };

/** The rows within one viewport of the table's visible scroll window, measured before paint. */
function useRowWindow(
  table: RefObject<ComponentRef<'table'> | null>,
  count: number
): RowWindow | null {
  const enabled = count > VIRTUALIZE_AFTER_ROWS;
  const [range, setRange] = useState<RowWindow>({
    start: 0,
    end: 50,
    rowHeight: ESTIMATED_ROW_HEIGHT,
  });
  useLayoutEffect(() => {
    const element = table.current;
    const scrollport = element?.parentElement;
    if (!enabled || !element || !scrollport) return;
    const tableElement = element;
    const scrollElement = scrollport;
    let frame = 0;
    function measure() {
      frame = 0;
      // Rows can differ by fractions of a pixel, so spacers use their average height.
      const rows =
        tableElement.querySelectorAll<HTMLElement>('tbody tr[data-row]');
      const first = rows[0];
      const last = rows[rows.length - 1];
      if (!first || !last) return;
      const rowHeight =
        Math.round(
          ((last.getBoundingClientRect().bottom -
            first.getBoundingClientRect().top) /
            rows.length) *
            100
        ) / 100;
      if (!rowHeight) return;
      const header = tableElement.tHead?.getBoundingClientRect().height ?? 0;
      const viewport = scrollElement.clientHeight;
      const top = Math.max(0, scrollElement.scrollTop - header);
      const overscan = Math.ceil(viewport / rowHeight);
      const next = {
        start: Math.max(0, Math.floor(top / rowHeight) - overscan),
        end: Math.min(
          count,
          Math.ceil((top + viewport) / rowHeight) + overscan
        ),
        rowHeight,
      };
      setRange(current =>
        current.start === next.start &&
        current.end === next.end &&
        current.rowHeight === next.rowHeight
          ? current
          : next
      );
    }
    function schedule() {
      frame ||= requestAnimationFrame(measure);
    }
    measure();
    scrollport.addEventListener('scroll', schedule, { passive: true });
    const observer = new ResizeObserver(schedule);
    observer.observe(scrollport);
    return () => {
      cancelAnimationFrame(frame);
      scrollport.removeEventListener('scroll', schedule);
      observer.disconnect();
    };
  }, [table, count, enabled]);
  if (!enabled) return null;
  const end = Math.min(range.end, count);
  return { ...range, start: Math.min(range.start, end), end };
}

/** Starts the vertical scrollbar below the sticky header instead of over it. */
function useHeaderInset(
  table: RefObject<ComponentRef<'table'> | null>,
  enabled: boolean
) {
  useLayoutEffect(() => {
    const header = table.current?.tHead;
    const scrollport = table.current?.parentElement;
    if (!enabled || !header || !scrollport) return;
    const observer = new ResizeObserver(() =>
      scrollport.style.setProperty(
        '--atbl-table-header-height',
        `${header.getBoundingClientRect().height}px`
      )
    );
    observer.observe(header);
    return () => {
      observer.disconnect();
      scrollport.style.removeProperty('--atbl-table-header-height');
    };
  }, [table, enabled]);
}

/** Each page or inspection mount owns its input and recovery focus. */
function TableWidgetTable<Row>({
  columns,
  headers,
  filterChips,
  visible,
  rowKey,
  rowCount,
  searchCount,
  matchCount,
  search,
  emptyFallback,
  noMatchesFallback,
  onClearFilters,
  onClearColumnFilters,
  scrolling,
  loading,
  skeletonRows,
}: Pick<
  TableWidgetBaseProps<Row>,
  | 'columns'
  | 'rowKey'
  | 'search'
  | 'emptyFallback'
  | 'noMatchesFallback'
  | 'onClearFilters'
> & {
  headers: ReactNode;
  filterChips: ReactNode;
  visible: readonly SearchHit<Row>[];
  rowCount: number;
  searchCount: number;
  matchCount: number;
  onClearColumnFilters: (() => void) | undefined;
  scrolling: boolean;
  loading: boolean;
  skeletonRows: number;
}) {
  const tableRef = useRef<ComponentRef<'table'>>(null);
  const searchInputRef = useRef<ComponentRef<'input'>>(null);
  const searchRef = useMergeRefs([searchInputRef, search?.inputProps?.ref]);
  const rowWindow = useRowWindow(tableRef, loading ? 0 : visible.length);
  useHeaderInset(tableRef, scrolling);
  const searchable = search && {
    label: search.label,
    placeholder: search.placeholder,
    value: search.value,
    onChange: search.onChange,
    resetValue: search.resetValue,
    inputProps: { ...search.inputProps, ref: searchRef },
    itemCount: rowCount,
  };
  const searchHasNoMatches = rowCount > 0 && searchCount === 0 && !!search;
  const columnFiltersHaveNoMatches =
    searchCount > 0 && matchCount === 0 && !!onClearColumnFilters;
  const canClearSearch =
    searchHasNoMatches && search.value !== (search.resetValue ?? '');
  function clearSearch() {
    search?.onChange(search.resetValue ?? '');
    requestAnimationFrame(() =>
      (searchInputRef.current ?? tableRef.current)?.focus()
    );
  }
  function clearFilters() {
    onClearFilters?.();
    tableRef.current?.focus();
  }
  function clearColumnFilters() {
    onClearColumnFilters?.();
    tableRef.current?.focus();
  }
  const noMatches =
    searchHasNoMatches ||
    columnFiltersHaveNoMatches ||
    (rowCount === 0 && !!onClearFilters);
  const emptyContent = noMatches
    ? (noMatchesFallback ?? {
        title: 'No matching results',
        description: searchHasNoMatches
          ? 'Try a different search.'
          : 'Try different filters.',
      })
    : emptyFallback;
  const recovery = canClearSearch ? (
    <Button onClick={clearSearch}>Clear search</Button>
  ) : columnFiltersHaveNoMatches ? (
    <Button onClick={clearColumnFilters}>Clear filters</Button>
  ) : rowCount === 0 && onClearFilters ? (
    <Button onClick={clearFilters}>Clear filters</Button>
  ) : undefined;
  const emptyAction = recovery ? (
    <>
      {emptyContent.action}
      {recovery}
    </>
  ) : (
    emptyContent.action
  );
  const rendered = rowWindow
    ? visible.slice(rowWindow.start, rowWindow.end)
    : visible;
  /** Keeps the scroll height of rows outside the rendered window. */
  function spacer(rows: number, rowHeight: number, position: string) {
    return (
      rows > 0 && (
        <tr
          key={position}
          aria-hidden="true"
          className="altertable-data-table-spacer"
        >
          {/* oxlint-disable-next-line jsx-a11y/control-has-associated-label -- An empty, hidden spacer has no content to label. */}
          <td colSpan={columns.length} style={{ height: rows * rowHeight }} />
        </tr>
      )
    );
  }
  return (
    <>
      {searchable && !loading && (
        <DataTableSearchField searchable={searchable} />
      )}
      {filterChips}
      <div
        className="altertable-data-table-scroll"
        data-scroll={scrolling ? 'vertical' : undefined}
      >
        <table
          ref={tableRef}
          tabIndex={-1}
          className="altertable-data-table"
          aria-busy={loading || undefined}
          aria-rowcount={rowWindow ? visible.length + 1 : undefined}
        >
          <thead>
            <tr aria-rowindex={rowWindow ? 1 : undefined}>{headers}</tr>
          </thead>
          <tbody aria-hidden={loading || undefined}>
            {loading ? (
              Array.from(
                {
                  length: Math.min(
                    100,
                    Math.max(0, Math.trunc(skeletonRows) || 0)
                  ),
                },
                (_, row) => (
                  <tr key={row}>
                    {columns.map(column => (
                      <td key={column.id} data-type={column.type}>
                        <Skeleton style={{ width: '70%', height: '1lh' }} />
                      </td>
                    ))}
                  </tr>
                )
              )
            ) : visible.length === 0 ? (
              <DataTableEmptyRow
                colSpan={columns.length}
                {...emptyContent}
                action={emptyAction}
              />
            ) : (
              <>
                {rowWindow &&
                  spacer(rowWindow.start, rowWindow.rowHeight, 'before')}
                {rendered.map((hit, index) => (
                  <tr
                    key={rowKey(hit.item)}
                    data-row=""
                    aria-rowindex={
                      rowWindow ? rowWindow.start + index + 2 : undefined
                    }
                  >
                    {columns.map((column, index) =>
                      index === 0 ? (
                        <th key={column.id} scope="row" data-type={column.type}>
                          {column.cell(hit.item, hit)}
                        </th>
                      ) : (
                        <td key={column.id} data-type={column.type}>
                          {column.cell(hit.item, hit)}
                        </td>
                      )
                    )}
                  </tr>
                ))}
                {rowWindow &&
                  spacer(
                    visible.length - rowWindow.end,
                    rowWindow.rowHeight,
                    'after'
                  )}
              </>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
