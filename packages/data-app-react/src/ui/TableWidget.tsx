import {
  Table,
  type ChartLink,
  type MenuSections,
  type TableCellValue,
  type TableColumn,
  type TableColumnVisibility,
  type TableSort,
} from '@altertable/data-app-visualization';
import {
  AppIcon,
  Button,
  classNames,
  isActiveFilter,
  matchesFilter,
  normalizeColumn,
  summarizeColumn,
  textKey,
  useAuthoringWarning,
  useShownItems,
  type ColumnValues,
  type ItemActions,
  type TableColumnFilter,
  type TableFilters,
} from '@altertable/data-app-visualization/internal';
import { formatCount, pluralize } from '@altertable/data-app/format';
import { type DataReading } from '@altertable/data-app/internal';
import { useMergeRefs } from '@floating-ui/react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ComponentRef,
  type ReactNode,
} from 'react';

import { useDateFormatting } from '../date-formatting.ts';
import { DataTableSearchField, type DataTableSearch } from './DataTable.tsx';
import { EmptyState } from './EmptyState.tsx';
import { type EmptyContent } from './presentation.ts';
import { type WidgetStatus } from './RequestHint.tsx';
import {
  createSearchItems,
  matchSearchText,
  type SearchAttribute,
  type SearchItemsOptions,
  type SearchMatchValue,
} from './searchItems.ts';
import { SearchMatch } from './SearchMatch.tsx';
import { ColumnFilterPopover, describeFilter } from './TableColumnFilter.tsx';
import { VisualizationWidget } from './VisualizationWidget.tsx';
import { type WidgetEvidence } from './WidgetEvidence.ts';

export type {
  TableCellState,
  TableCellValue,
  TableColumnVisibility,
  TableSort,
  TableSortDirection,
} from '@altertable/data-app-visualization';
export type {
  TableColumnFilter,
  TableFilters,
} from '@altertable/data-app-visualization/internal';

/** A `Table` column. A custom `cell` marks the search's terms in the text it
 * draws with `cell.mark`. */
export type TableWidgetColumn<Row> = TableColumn<Row>;

/** A search field above the table. A `label` alone searches every text column;
 * `attributes` chooses the fields, and `find` replaces how rows are found. */
export type TableWidgetSearch<Row> = Pick<
  DataTableSearch,
  'label' | 'placeholder' | 'resetValue' | 'inputProps'
> & {
  /** Initial query; the table keeps it unless `value` is set. */
  defaultValue?: string;
  /** Controlled query. */
  value?: string;
  onChange?: (value: string) => void;
  /** Finds what to mark in a cell's text; by default, the query's words. Return
   * `matchSearchText(text, words)` to mark other words, and empty `ranges` to
   * mark nothing. */
  mark?: (
    text: string,
    context: { query: string; column: string }
  ) => SearchMatchValue;
} & (
    | ({
        /** The fields to search; by default, every text column. A field named
         * after a column marks its matches there. */
        attributes?: SearchItemsOptions<Row>['attributes'];
        find?: never;
      } & Pick<SearchItemsOptions<Row>, 'mode' | 'fuzzyThreshold'>)
    | {
        /** Returns the matching rows, best first, for a trimmed, nonempty query.
         * Return the supplied rows themselves, not copies. Column filters,
         * sorting, and pagination apply to the result. */
        find: (rows: readonly Row[], query: string) => readonly Row[];
        attributes?: never;
        mode?: never;
        fuzzyThreshold?: never;
      }
  );

export type TableDisplayMode =
  | {
      /** Positive integer preview cap after search, filters, and sorting; disables
       * pagination. Other values show every row and report an authoring warning. */
      limit: number;
      pagination?: never;
    }
  | {
      /** Local pagination after search, filters, and sorting: 10 rows by default. false shows
       * all supplied rows in a scrolling table that renders only the rows near the viewport.
       * pageSize must be a positive integer; other values fall back to 10 and report an
       * authoring warning. Counts refer only to supplied rows.
       * The widget shares the current page with inspection. */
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
  /** Shown and hidden columns over the default, which hides `low` priority
   * columns while the table is narrow. */
  defaultColumnVisibility?: TableColumnVisibility;
  /** Controlled column visibility. */
  columnVisibility?: TableColumnVisibility;
  onColumnVisibilityChange?: (visibility: TableColumnVisibility) => void;
};

/** The page search that found a table's rows, such as a view's `searchFilter()`. */
type TablePageSearch = {
  /** The query the rows answer: the displayed one, not the one being typed. */
  query: string;
  /** The columns the search reads, to mark only those; every column otherwise. */
  columns?: readonly string[];
  /** Changes the page search: cell menus search a value, and an empty result
   * offers to clear the search. */
  onChange?: (query: string) => void;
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
  /** Searches the supplied rows, in a field above the table. */
  search?: TableWidgetSearch<Row>;
  /** The page search that found these rows: cells mark its terms, and the
   * table announces and recovers from its results. */
  pageSearch?: TablePageSearch;
  /** Actions for each row, in its menu and its actions cell. */
  itemActions?: ItemActions<Row>;
  /** Hovering a row points linked charts at the same category or time, and
   * pointing at one in a chart marks its row. Rows are known by their first column. */
  link?: ChartLink;
  /** Valid result with no rows; the header remains visible. */
  emptyFallback: EmptyContent;
  /** No local search or column filter matches, or explicitly filtered results. Defaults to “No matching results” with recovery guidance. */
  noMatchesFallback?: EmptyContent;
} & TableDisplayMode &
  TableViewState &
  Omit<ComponentProps<'section'>, 'about' | 'title' | 'children'>;

/** Composes VisualizationWidget with a `Table`, search, and column filters.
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

export function TableWidget<Row>(props: TableWidgetProps<Row>) {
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

type FilterableColumn<Row> = TableWidgetColumn<Row> & {
  value: NonNullable<TableWidgetColumn<Row>['value']>;
};
function isFilterable<Row>(
  column: TableWidgetColumn<Row>
): column is FilterableColumn<Row> {
  return column.value !== undefined;
}
function readValue<Row>(column: FilterableColumn<Row>, row: Row) {
  return typeof column.value === 'function'
    ? column.value(row)
    : (row as Record<string, TableCellValue>)[column.value];
}

function isText<Row>(column: TableWidgetColumn<Row>) {
  return (column.type ?? 'text') === 'text';
}

/** Text columns as search fields, named after their columns. */
function textAttributes<Row>(columns: readonly TableWidgetColumn<Row>[]) {
  return columns.flatMap(column =>
    isFilterable(column) && isText(column)
      ? [
          {
            name: column.id,
            getter: (row: Row) => textKey(readValue(column, row)),
          },
        ]
      : []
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
  pageSearch,
  itemActions,
  link,
  limit,
  pagination,
  emptyFallback,
  noMatchesFallback,
  loading = false,
  skeletonRows,
  defaultSort,
  sort,
  onSortChange,
  defaultFilters,
  filters: filtersProp,
  onFiltersChange,
  defaultColumnVisibility,
  columnVisibility,
  onColumnVisibilityChange,
  ...props
}: TableWidgetBaseProps<Row> & {
  rows: readonly Row[];
  loading?: boolean;
  skeletonRows?: number;
}) {
  const name = typeof title === 'string' ? title : 'Table';
  const rows = useShownItems(name, 'rows', suppliedRows, (row, unique) => {
    const key = rowKey(row);
    return typeof key === 'number' && !Number.isFinite(key)
      ? 'with a non-finite key'
      : unique(String(key));
  });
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

  const resetValue = search?.resetValue ?? '';
  const [searchValue, setSearchValue] = useControllable(
    search?.value,
    search?.defaultValue ?? resetValue,
    search?.onChange
  );
  const localQuery = search ? searchValue.trim() : '';
  const find = search?.find;
  const searchMode = search?.mode;
  const fuzzyThreshold = search?.fuzzyThreshold;
  const suppliedAttributes = search?.attributes;
  const attributes: readonly SearchAttribute<Row>[] = useMemo(
    () => suppliedAttributes ?? textAttributes(columns),
    [suppliedAttributes, columns]
  );

  // Each column's values are normalized once per result, and only when filtered.
  const columnSignature = columns
    .map(column => `${column.id}:${column.type ?? ''}`)
    .join();
  const columnCache = useMemo(
    () => new LazyCache<ColumnValues>(),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the signature identifies the columns.
    [rows, timeZone, columnSignature]
  );
  const columnValues = useCallback(
    (column: FilterableColumn<Row>) =>
      columnCache.get(column.id, () =>
        normalizeColumn(
          column.type ?? 'text',
          rows.map(row => readValue(column, row) as never),
          timeZone
        )
      ),
    [columnCache, rows, timeZone]
  );
  const rowIndex = useMemo(
    () => new Map(rows.map((row, index) => [row, index])),
    [rows]
  );

  const searchRows = useMemo(() => createSearchItems(rows), [rows]);
  const found: readonly Row[] = useMemo(() => {
    if (!localQuery) return rows;
    if (find) return find(rows, localQuery);
    return searchRows(localQuery, {
      attributes,
      mode: searchMode,
      fuzzyThreshold,
    }).map(hit => hit.item);
  }, [
    rows,
    localQuery,
    find,
    searchRows,
    attributes,
    searchMode,
    fuzzyThreshold,
  ]);
  // Filters look rows up by identity, so a copy could never match one.
  const searched = useMemo(
    () => found.filter(row => rowIndex.has(row)),
    [found, rowIndex]
  );
  useAuthoringWarning(
    name,
    searched.length === found.length
      ? undefined
      : 'TableWidget search.find returned rows that were not supplied; leaving them out. Return the rows it receives, not copies.'
  );
  const ranked = useMemo(
    () =>
      searchMode === 'fuzzy' ||
      searched.some((row, index) => {
        const previous = searched[index - 1];
        return (
          previous !== undefined &&
          (rowIndex.get(previous) ?? 0) > (rowIndex.get(row) ?? 0)
        );
      }),
    [searchMode, searched, rowIndex]
  );
  const activeFilters = useMemo(
    () =>
      columns.flatMap(column => {
        const filter = filters[column.id];
        return isFilterable(column) && isActiveFilter(filter)
          ? [{ column, filter, values: columnValues(column) }]
          : [];
      }),
    [columns, filters, columnValues]
  );
  const filtered = useMemo(
    () =>
      activeFilters.length
        ? searched.filter(row => {
            const index = rowIndex.get(row);
            return (
              index !== undefined &&
              activeFilters.every(({ filter, values }) =>
                matchesFilter(values, index, filter)
              )
            );
          })
        : searched,
    [activeFilters, searched, rowIndex]
  );
  const matchCount = filtered.length;

  // Cells mark the terms of the search that found their rows, in the columns
  // it reads: the table's own attributes named after columns, or the page's.
  const query = localQuery || pageSearch?.query.trim() || '';
  const searchedColumns = useMemo(
    () => (find ? undefined : attributes.map(attribute => attribute.name)),
    [find, attributes]
  );
  const mark = localQuery ? search?.mark : undefined;
  const markedColumns = localQuery ? searchedColumns : pageSearch?.columns;
  const highlight = useMemo(
    () =>
      query
        ? (text: string, column: string) => {
            if (markedColumns && !markedColumns.includes(column)) return text;
            const match = mark
              ? mark(text, { query, column })
              : matchSearchText(text, query);
            return match.ranges.length ? <SearchMatch match={match} /> : text;
          }
        : undefined,
    [query, markedColumns, mark]
  );
  function setColumnFilter(id: string, filter: TableColumnFilter | undefined) {
    const { [id]: _, ...rest } = filters;
    setFilters(filter ? { ...rest, [id]: filter } : rest);
  }

  const pageSize =
    pagination === false || limit !== undefined
      ? null
      : (pagination?.pageSize ?? 10);
  // A new result, search, filter, or page size returns to the first page; the
  // table returns there for a new sort. Inspection shares the page.
  const rowKeys = useMemo(
    () => JSON.stringify(rows.map(row => String(rowKey(row)))),
    [rows, rowKey]
  );
  const viewKey = JSON.stringify([
    rowKeys,
    localQuery,
    filters,
    pageSize,
    sort,
  ]);
  const [pageState, setPageState] = useState({ page: 0, viewKey });
  if (pageState.viewKey !== viewKey) setPageState({ page: 0, viewKey });

  const [filterEditor, setFilterEditor] = useState<{
    column: string;
    anchor: Element;
  } | null>(null);
  const editedColumn = filterEditor
    ? columns.find(column => column.id === filterEditor.column)
    : undefined;

  const tableColumns = useMemo(
    () =>
      columns.map(column =>
        isActiveFilter(filters[column.id])
          ? {
              ...column,
              header: (
                <>
                  {column.header ?? column.label}
                  <span className="altertable-sr-only">, filtered</span>
                  <AppIcon
                    name="filters"
                    size={12}
                    className="altertable-table-header-filtered"
                  />
                </>
              ),
            }
          : column
      ) as unknown as readonly [TableColumn<Row>, ...TableColumn<Row>[]],
    [columns, filters]
  );

  function columnMenu(id: string): MenuSections {
    const column = columns.find(item => item.id === id);
    if (!column || !isFilterable(column)) return [];
    const active = isActiveFilter(filters[id]);
    return [
      [
        {
          id: '$filter',
          label: active ? 'Edit filter…' : 'Filter…',
          icon: <AppIcon name="filters" />,
          onSelect: origin =>
            origin && setFilterEditor({ column: id, anchor: origin }),
        },
        ...(active
          ? [
              {
                id: '$clear-filter',
                label: 'Clear filter',
                icon: <AppIcon name="clearFilters" />,
                onSelect: () => setColumnFilter(id, undefined),
              },
            ]
          : []),
      ],
    ];
  }
  // A cell narrows the table to its value, or searches for it.
  const searchFor = search ? setSearchValue : pageSearch?.onChange;
  function cellMenu(row: Row, id: string): MenuSections {
    const column = columns.find(item => item.id === id);
    if (!column || !isFilterable(column)) return [];
    const filter = valueFilter(column, row);
    const current = filters[id];
    const text = isText(column) ? textKey(readValue(column, row)) : '';
    return [
      [
        ...(filter
          ? [
              {
                id: '$filter-value',
                label: `Show only “${describeFilter(filter, locale)}”`,
                icon: <AppIcon name="filters" />,
                disabled: JSON.stringify(current) === JSON.stringify(filter),
                onSelect: () => setColumnFilter(id, filter),
              },
            ]
          : []),
        ...(searchFor && text && text.trim() !== query
          ? [
              {
                id: '$search-value',
                label: `Search for “${text}”`,
                icon: <AppIcon name="search" />,
                onSelect: () => searchFor(text),
              },
            ]
          : []),
      ],
    ];
  }
  /** The filter that keeps only rows with this row's value; none for a
   * missing number or time, which no range or day can hold. */
  function valueFilter(
    column: FilterableColumn<Row>,
    row: Row
  ): TableColumnFilter | undefined {
    const index = rowIndex.get(row);
    if (index === undefined) return undefined;
    const values = columnValues(column);
    if (values.kind === 'text')
      return { kind: 'values', values: [values.keys[index] ?? ''] };
    if (values.kind === 'number') {
      const value = values.values[index];
      return value === null || value === undefined
        ? undefined
        : { kind: 'range', min: value, max: value };
    }
    const day = values.days[index];
    return day ? { kind: 'days', from: day, to: day } : undefined;
  }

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
      visual={
        <div className="altertable-table-widget-content">
          <TableWidgetTable
            name={name}
            columns={tableColumns}
            filterChips={activeFilters.map(({ column, filter }) => ({
              id: column.id,
              label: column.label,
              text: describeFilter(filter, locale),
            }))}
            onRemoveColumnFilter={id => setColumnFilter(id, undefined)}
            rows={filtered}
            rowKey={rowKey}
            rowCount={rows.length}
            searchCount={searched.length}
            search={
              search && {
                label: search.label,
                placeholder: search.placeholder,
                inputProps: search.inputProps,
                resetValue,
                value: searchValue,
                onChange: setSearchValue,
              }
            }
            pageSearch={pageSearch}
            emptyFallback={emptyFallback}
            noMatchesFallback={noMatchesFallback}
            onClearFilters={onClearFilters}
            onClearColumnFilters={
              activeFilters.length ? () => setFilters({}) : undefined
            }
            loading={loading}
            skeletonRows={skeletonRows}
            table={{
              defaultSort,
              sort,
              onSortChange,
              pagination: pageSize ? { pageSize } : false,
              limit,
              page: pageState.page,
              onPageChange: page => setPageState({ page, viewKey }),
              itemActions,
              link,
              timeZone,
              locale,
              columnMenu,
              menu: cellMenu,
              highlight,
              // A search may rank its results; sorting can return to that order.
              orderLabel: localQuery && ranked ? 'Best match' : undefined,
              defaultColumnVisibility,
              columnVisibility,
              onColumnVisibilityChange,
            }}
          />
          {filterEditor && editedColumn && isFilterable(editedColumn) && (
            <ColumnFilterPopover
              label={editedColumn.label}
              kind={editedColumn.type ?? 'text'}
              triggerRef={{ current: filterEditor.anchor }}
              placement={isText(editedColumn) ? 'bottom start' : 'bottom end'}
              onClose={() => {
                setFilterEditor(null);
                if (filterEditor.anchor instanceof HTMLElement)
                  filterEditor.anchor.focus();
              }}
              value={filters[editedColumn.id]}
              summary={summarizeColumn(columnValues(editedColumn), collator)}
              onChange={filter => setColumnFilter(editedColumn.id, filter)}
            />
          )}
        </div>
      }
    />
  );
}

type TableOptions<Row> = Pick<
  ComponentProps<typeof Table<Row>>,
  | 'defaultSort'
  | 'sort'
  | 'onSortChange'
  | 'pagination'
  | 'limit'
  | 'page'
  | 'onPageChange'
  | 'itemActions'
  | 'link'
  | 'timeZone'
  | 'locale'
  | 'columnMenu'
  | 'menu'
  | 'highlight'
  | 'orderLabel'
  | 'defaultColumnVisibility'
  | 'columnVisibility'
  | 'onColumnVisibilityChange'
>;

type FilterChip = { id: string; label: string; text: string };

type TableWidgetTableProps<Row> = Pick<
  TableWidgetBaseProps<Row>,
  | 'rowKey'
  | 'pageSearch'
  | 'emptyFallback'
  | 'noMatchesFallback'
  | 'onClearFilters'
> & {
  name: string;
  search: Omit<DataTableSearch, 'itemCount'> | undefined;
  columns: readonly [TableColumn<Row>, ...TableColumn<Row>[]];
  filterChips: readonly FilterChip[];
  onRemoveColumnFilter: (id: string) => void;
  rows: readonly Row[];
  rowCount: number;
  searchCount: number;
  onClearColumnFilters: (() => void) | undefined;
  loading: boolean;
  skeletonRows: number | undefined;
  table: TableOptions<Row>;
};

/** Each page or inspection mount owns its input and recovery focus. */
function TableWidgetTable<Row>({
  name,
  columns,
  filterChips,
  onRemoveColumnFilter,
  rows,
  rowKey,
  rowCount,
  searchCount,
  search,
  pageSearch,
  emptyFallback,
  noMatchesFallback,
  onClearFilters,
  onClearColumnFilters,
  loading,
  skeletonRows,
  table,
}: TableWidgetTableProps<Row>) {
  const tableRef = useRef<ComponentRef<'table'>>(null);
  const searchInputRef = useRef<ComponentRef<'input'>>(null);
  const searchRef = useMergeRefs([searchInputRef, search?.inputProps?.ref]);
  const searchable = search && {
    ...search,
    inputProps: { ...search.inputProps, ref: searchRef },
    itemCount: rowCount,
  };
  const searching = !!search && search.value !== (search.resetValue ?? '');
  // Down moves from the table's search into its results, and Escape on a cell
  // returns there. The field comes and goes with the rows, so this follows it.
  useEffect(() => {
    const table = tableRef.current;
    const input = searchInputRef.current;
    if (!table || !input) return;
    function intoResults(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing) return;
      if (event.key !== 'ArrowDown') return;
      if (!table?.querySelector('tbody [data-row]')) return;
      event.preventDefault();
      table.focus();
    }
    function backToSearch(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      if (!(event.target as Element).hasAttribute('data-cell-target')) return;
      event.preventDefault();
      input?.focus();
    }
    input.addEventListener('keydown', intoResults);
    table.addEventListener('keydown', backToSearch);
    return () => {
      input.removeEventListener('keydown', intoResults);
      table.removeEventListener('keydown', backToSearch);
    };
  });

  const pageQuery = pageSearch?.query.trim() ?? '';
  const searchHasNoMatches = rowCount > 0 && searchCount === 0 && !!search;
  // Clearing the page's filters keeps the search, so it comes first.
  const pageSearchHasNoMatches =
    rowCount === 0 && !!pageQuery && !onClearFilters;
  const columnFiltersHaveNoMatches =
    searchCount > 0 && rows.length === 0 && !!onClearColumnFilters;
  const canClearSearch = searchHasNoMatches && searching;
  function clearSearch() {
    search?.onChange(search.resetValue ?? '');
    requestAnimationFrame(() =>
      (searchInputRef.current ?? tableRef.current)?.focus()
    );
  }
  function clearPageSearch() {
    pageSearch?.onChange?.('');
    tableRef.current?.focus();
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
    pageSearchHasNoMatches ||
    columnFiltersHaveNoMatches ||
    (rowCount === 0 && !!onClearFilters);
  const emptyContent = noMatches
    ? (noMatchesFallback ?? {
        title: pageSearchHasNoMatches
          ? `No results for “${pageQuery}”`
          : 'No matching results',
        description:
          searchHasNoMatches || pageSearchHasNoMatches
            ? 'Try a different search.'
            : 'Try different filters.',
      })
    : emptyFallback;
  const recovery = canClearSearch ? (
    <Button onClick={clearSearch}>Clear search</Button>
  ) : pageSearchHasNoMatches && pageSearch?.onChange ? (
    <Button onClick={clearPageSearch}>Clear search</Button>
  ) : columnFiltersHaveNoMatches ? (
    <Button onClick={clearColumnFilters}>Clear filters</Button>
  ) : rowCount === 0 && onClearFilters ? (
    <Button onClick={clearFilters}>Clear filters</Button>
  ) : undefined;
  return (
    <>
      {searchable && (!loading || searching) && (
        <DataTableSearchField
          searchable={searchable}
          busy={loading}
          status={
            searching && !loading
              ? `${formatCount(rows.length)} of ${formatCount(rowCount)}`
              : undefined
          }
        />
      )}
      {/* The page search's results are read out as they arrive. */}
      {pageSearch && (
        <output className="altertable-sr-only">
          {pageQuery && !loading
            ? `${name}: ${formatCount(rows.length)} ${pluralize(rows.length, 'result')} for “${pageQuery}”`
            : ''}
        </output>
      )}
      {filterChips.length > 0 && (
        <ColumnFilterChips
          chips={filterChips}
          // The removed button had focus, which moves on to the rows.
          onRemove={id => {
            onRemoveColumnFilter(id);
            tableRef.current?.focus();
          }}
          onClear={clearColumnFilters}
        />
      )}
      <Table
        {...table}
        ref={tableRef}
        ariaLabel={name}
        rows={rows}
        id={rowKey}
        columns={columns}
        loading={loading}
        skeletonRows={skeletonRows}
        empty={
          <EmptyState
            title={emptyContent.title}
            description={emptyContent.description}
            action={
              recovery ? (
                <>
                  {emptyContent.action}
                  {recovery}
                </>
              ) : (
                emptyContent.action
              )
            }
            variant="table"
          />
        }
      />
    </>
  );
}

type ColumnFilterChipsProps = {
  chips: readonly FilterChip[];
  onRemove: (id: string) => void;
  onClear: () => void;
};

/** The table's active column filters, each with its own way out. */
function ColumnFilterChips({
  chips,
  onRemove,
  onClear,
}: ColumnFilterChipsProps) {
  return (
    <ul className="altertable-table-filters" aria-label="Column filters">
      {chips.map(({ id, label, text }) => (
        <li key={id} className="altertable-table-filter-chip">
          <span>
            <span className="altertable-table-filter-chip-label">{label}</span>{' '}
            {text}
          </span>
          <button
            type="button"
            data-atbl-focus="ring"
            data-atbl-control="action"
            aria-label={`Remove ${label} filter`}
            onClick={() => onRemove(id)}
          >
            <AppIcon name="close" size={14} />
          </button>
        </li>
      ))}
      {chips.length > 1 && (
        <li>
          <Button variant="ghost" size="compact" onClick={onClear}>
            Clear all
          </Button>
        </li>
      )}
    </ul>
  );
}
