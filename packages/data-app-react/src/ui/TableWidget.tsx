import { formatCount, pluralize } from '@altertable/data-app/format';
import {
  assertAuthoring,
  type DataReading,
} from '@altertable/data-app/internal';
import { useMergeRefs } from '@floating-ui/react';
import {
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type ComponentProps,
} from 'react';

import { Button } from './Button.tsx';
import { classNames } from './classNames.ts';
import {
  checkData,
  useAuthoringWarning,
  useDataWarning,
} from './data-warnings.ts';
import {
  DataTable,
  DataTableEmptyRow,
  type DataTableSearch,
} from './DataTable.tsx';
import { AppIcon } from './icons.ts';
import { type EmptyContent } from './presentation.ts';
import { type WidgetStatus } from './RequestHint.tsx';
import {
  createSearchItems,
  type SearchHit,
  type SearchItemsOptions,
} from './searchItems.ts';
import { Skeleton } from './Skeleton.tsx';
import { Tooltip } from './Tooltip.tsx';
import { VisualizationWidget } from './VisualizationWidget.tsx';
import { type WidgetEvidence } from './WidgetEvidence.ts';

export type TableWidgetColumn<Row> = {
  /** Stable, nonempty identity; unique within this table. */
  id: string;
  header: ReactNode;
  type?: 'number' | 'datetime';
  /** Render this column's value for one row. The table owns its cell element and semantics. */
  cell: (row: Row, hit?: SearchHit<Row>) => ReactNode;
};

export type TableWidgetSearch<Row> = Omit<DataTableSearch, 'itemCount'> &
  Pick<SearchItemsOptions<Row>, 'attributes' | 'mode' | 'fuzzyThreshold'>;

export type TableDisplayMode =
  | {
      /** Positive integer preview cap after search; disables pagination. Other values
       * fall back to pages of 10 rows and report an authoring warning. */
      limit: number;
      pagination?: never;
    }
  | {
      /** Local pagination after search: 10 rows by default, false shows all supplied rows.
       * pageSize must be a positive integer; other values fall back to 10 and report an
       * authoring warning. Counts refer only to supplied rows.
       * The widget owns bottom-footer controls and shares the current page with inspection. */
      pagination?: { pageSize: number } | false;
      limit?: never;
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
  /** No local search matches or explicitly filtered results. Defaults to “No matching results” with recovery guidance. */
  noMatchesFallback?: EmptyContent;
} & TableDisplayMode &
  Omit<ComponentProps<'section'>, 'about' | 'title' | 'children'>;

/** Composes VisualizationWidget with DataTable, search, and local pagination.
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
  ...props
}: TableWidgetBaseProps<Row> & {
  rows: readonly Row[];
  loading?: boolean;
  skeletonRows?: number;
}) {
  const { rows, rowKeys, warning } = useMemo(() => {
    const keys = new Set<string>();
    const checked = checkData('rows', suppliedRows, row => {
      const key = rowKey(row);
      if (typeof key === 'string' ? !key.trim() : !Number.isFinite(key))
        return 'with a blank key';
      if (keys.has(String(key))) return 'with a duplicate key';
      keys.add(String(key));
      return undefined;
    });
    return {
      rows: checked.warning ? checked.items : suppliedRows,
      rowKeys: JSON.stringify([...keys]),
      warning: checked.warning,
    };
  }, [suppliedRows, rowKey]);
  useDataWarning(
    typeof title === 'string' ? title : 'Table',
    warning,
    suppliedRows.length - rows.length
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
  const matchCount = hits?.length ?? rows.length;

  const pageSize =
    pagination === false || limit !== undefined
      ? null
      : (pagination?.pageSize ?? 10);
  const [pageState, setPageState] = useState({
    page: 0,
    rowKeys,
    searchValue: search?.value,
    pageSize,
  });
  if (
    pageState.rowKeys !== rowKeys ||
    pageState.searchValue !== search?.value ||
    pageState.pageSize !== pageSize
  ) {
    setPageState({ page: 0, rowKeys, searchValue: search?.value, pageSize });
  }
  const pageCount = pageSize
    ? Math.max(1, Math.ceil(matchCount / pageSize))
    : 1;
  const page = Math.min(pageState.page, pageCount - 1);
  const start = pageSize ? page * pageSize : 0;
  const end = pageSize ? start + pageSize : Math.max(0, limit ?? matchCount);
  const visible = hits
    ? hits.slice(start, end)
    : rows.slice(start, end).map(item => ({ item, score: 0, matches: {} }));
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
            onClick={() =>
              setPageState({
                page: page - 1,
                rowKeys,
                searchValue: search?.value,
                pageSize,
              })
            }
          >
            <AppIcon name="previousMonth" size={16} />
          </Button>
        </Tooltip>
        <Tooltip content="Next page">
          <Button
            size="icon-compact"
            aria-label="Next page"
            disabled={page >= pageCount - 1}
            onClick={() =>
              setPageState({
                page: page + 1,
                rowKeys,
                searchValue: search?.value,
                pageSize,
              })
            }
          >
            <AppIcon name="nextMonth" size={16} />
          </Button>
        </Tooltip>
      </span>
    </nav>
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
            visible={visible}
            rowKey={rowKey}
            rowCount={rows.length}
            matchCount={matchCount}
            search={search}
            emptyFallback={emptyFallback}
            noMatchesFallback={noMatchesFallback}
            onClearFilters={onClearFilters}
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

/** Each page or inspection mount owns its input and recovery focus. */
function TableWidgetTable<Row>({
  columns,
  visible,
  rowKey,
  rowCount,
  matchCount,
  search,
  emptyFallback,
  noMatchesFallback,
  onClearFilters,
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
  visible: readonly SearchHit<Row>[];
  rowCount: number;
  matchCount: number;
  loading: boolean;
  skeletonRows: number;
}) {
  const tableRef = useRef<ComponentRef<'table'>>(null);
  const searchInputRef = useRef<ComponentRef<'input'>>(null);
  const searchRef = useMergeRefs([searchInputRef, search?.inputProps?.ref]);
  const searchable = search && {
    label: search.label,
    placeholder: search.placeholder,
    value: search.value,
    onChange: search.onChange,
    resetValue: search.resetValue,
    inputProps: { ...search.inputProps, ref: searchRef },
    itemCount: rowCount,
  };
  const searchHasNoMatches = rowCount > 0 && matchCount === 0 && !!search;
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
  const noMatches = searchHasNoMatches || (rowCount === 0 && !!onClearFilters);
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
  return (
    <DataTable
      ref={tableRef}
      tabIndex={-1}
      searchable={loading ? undefined : searchable}
      aria-busy={loading || undefined}
    >
      <thead>
        <tr>
          {columns.map(column => (
            <th key={column.id} scope="col" data-type={column.type}>
              {column.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody aria-hidden={loading || undefined}>
        {loading ? (
          Array.from(
            {
              length: Math.min(100, Math.max(0, Math.trunc(skeletonRows) || 0)),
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
          visible.map(hit => (
            <tr key={rowKey(hit.item)}>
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
          ))
        )}
      </tbody>
    </DataTable>
  );
}
