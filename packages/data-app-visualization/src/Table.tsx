import {
  formatCount,
  formatDate,
  formatDateTime,
  pluralize,
  type DateFormat,
} from '@altertable/data-app/format';
import {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ClipboardEvent,
  type ComponentRef,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react';

import {
  filledSections,
  isContextMenuKey,
  primaryAction,
  runAction,
  useMenu,
  withOrigin,
  type MenuAction,
  type MenuAnchor,
  type MenuEntry,
  type MenuSections,
} from './action-menu.tsx';
import { Button } from './Button.tsx';
import { changeOf, type Change } from './change.ts';
import {
  chartLinkStore,
  type ChartLink,
  type ChartLinkStore,
} from './chart-link.ts';
import { formatterFor, type ChartValueFormat } from './chart-model.ts';
import { withUnit, type ChartUnit } from './chart-unit.ts';
import { chartColor } from './chartColor.ts';
import { classNames } from './classNames.ts';
import { useAuthoringWarning, useShownItems } from './data-warnings.ts';
import {
  actionSections,
  ExplorationActionControl,
  rowMenu,
  type ItemActions,
} from './ExplorationActionControl.tsx';
import { AppIcon } from './icons.ts';
import { copyEntries, useCopy } from './item-menu.tsx';
import { nodeText } from './node-text.ts';
import { type DataStateProps } from './Placeholder.tsx';
import { fieldReader, type RowField } from './row-field.ts';
import { useScrollGuard } from './scroll-guard.ts';
import { Skeleton } from './Skeleton.tsx';
import {
  compareRows,
  normalizeColumn,
  textKey,
  type TableCellValue,
  type TableColumnKind,
  type TableSort,
  type TableSortDirection,
} from './table-values.ts';
import { Tooltip } from './Tooltip.tsx';

export type {
  TableCellValue,
  TableSort,
  TableSortDirection,
} from './table-values.ts';

type TableColumnBase<Row> = {
  /** Stable and unique within the table. A number column whose ID matches a linked
   * chart's series highlights with it. */
  id: string;
  /** Names the column in its header, menus, readings, and copied data. */
  label: string;
  /** Header content when it needs more than the label, such as an icon. */
  header?: ReactNode;
  /** What the column means, such as a metric's definition: its header shows it
   * on hover and focus. */
  description?: ReactNode;
  /** A `low` column hides first when the table is too narrow for every
   * column; its header menu shows it again. */
  priority?: 'low';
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
export type TableTextColumn<Row> = TableColumnBase<Row> & {
  type?: 'text';
  /** The value to show, sort, and copy. Without it, the column shows `cell` and
   * cannot be sorted. */
  value?: RowField<Row, TableCellValue>;
  /** Marks each value with a swatch in the color `chartColor` gives it, so a
   * category reads the same in the table as in the charts beside it. */
  category?: boolean;
};

export type TableNumberColumn<Row> = TableColumnBase<Row> & {
  type: 'number';
  /** Missing values read as missing, never as zero, and sort last. */
  value: RowField<Row, number | null | undefined>;
  valueFormat?: ChartValueFormat;
  /** Names what the values count in readings and copies, as in charts. */
  unit?: ChartUnit;
  /** Draws each value as a bar behind it, against the column's largest value. */
  bar?: boolean;
  /** The value in the comparison period, to show the change beside each value. */
  previous?: RowField<Row, number | null | undefined>;
  /** Which way the change is good news: `up` colors rises green and falls red,
   * `down` the reverse. Without it, changes stay neutral. */
  favorableDirection?: 'up' | 'down';
  /** Adds the column's sum or average over every row to a footer row. The
   * first column names the footer row, so it cannot show a total. */
  total?: 'sum' | 'average';
};

/** Instants, or calendar dates as `YYYY-MM-DD`, shown in `timeZone`. */
export type TableDateTimeColumn<Row> = TableColumnBase<Row> & {
  type: 'datetime';
  value: RowField<Row, string | number | Date | null | undefined>;
  /** `{ kind: 'date' }` for calendar days, or `{ kind: 'dateTime' }` with its
   * `precision`, `timeZone`, and `locale`. Without it, `YYYY-MM-DD` strings
   * read as days and other values as instants in the table's `timeZone`. */
  valueFormat?: DateFormat;
};

export type TableColumn<Row> =
  | TableTextColumn<Row>
  | TableNumberColumn<Row>
  | TableDateTimeColumn<Row>;

/** Shown (`true`) or hidden (`false`) columns by ID; others keep their default.
 * The first column always shows: it names each row. */
export type TableColumnVisibility = Readonly<Record<string, boolean>>;

export type TableProps<Row> = {
  /** Names the table for assistive technology and leads copied summaries. */
  ariaLabel: string;
  rows: readonly Row[];
  /** A stable, unique key per row. Rows with a blank or repeated key are skipped
   * and reported. */
  id: RowField<Row, string | number>;
  /** The first column names each row. */
  columns: readonly [TableColumn<Row>, ...TableColumn<Row>[]];
  /** Initial sort; omit to keep the order of `rows`. */
  defaultSort?: TableSort;
  /** Controlled sort; null keeps the order of `rows`. */
  sort?: TableSort | null;
  onSortChange?: (sort: TableSort | null) => void;
  /** Names the order of `rows`, such as "Best match" for search results.
   * Header menus then offer it back after sorting, in place of "Clear sort". */
  orderLabel?: string;
  /** Marks matches in cell text, such as a search's terms: returns the text with
   * `<mark>`s around each match. Every column's text is marked, and custom
   * cells get `mark` to do the same. */
  highlight?: (text: string, column: string) => ReactNode;
  /** Which columns show, by column ID, over the default: every column, less
   * `low` priority ones while the table is narrow. Header menus change it. */
  defaultColumnVisibility?: TableColumnVisibility;
  /** Controlled column visibility. */
  columnVisibility?: TableColumnVisibility;
  onColumnVisibilityChange?: (visibility: TableColumnVisibility) => void;
  /** Pages of `pageSize` rows. Without it, every row shows in a scrolling table
   * that draws only the rows near the viewport. */
  pagination?: { pageSize: number } | false;
  /** Shows only the first rows after sorting, as a preview. */
  limit?: number;
  /** Controlled page, from 0. A new sort returns to the first page. */
  page?: number;
  onPageChange?: (page: number) => void;
  /** Actions for a row. The one marked `primary`, or a sole one, runs on Enter. */
  itemActions?: ItemActions<Row>;
  /** More entries for a cell's menu, after the row's actions. */
  menu?: (row: Row, column: string) => MenuSections;
  /** More entries for a column's header menu, after sorting. Each `onSelect`
   * receives the header's button, to anchor a popover such as a filter. */
  columnMenu?: (column: string) => MenuSections;
  /** Hovering a row points linked charts at the same category or time, and
   * pointing at one in a chart marks its row. Keys come from the first column. */
  link?: ChartLink;
  /** For datetime columns, sorting, and day boundaries. Defaults to UTC. */
  timeZone?: string;
  locale?: string;
  /** Placeholder rows while loading. Defaults to the page size, or 5. */
  skeletonRows?: number;
  ref?: Ref<ComponentRef<'table'>>;
  className?: string;
} & DataStateProps;

/** Unpaginated tables taller than this scroll inside their frame under a sticky header. */
const SCROLL_AFTER_ROWS = 25;
/** Longer tables draw only the rows near the visible scroll window. */
const VIRTUALIZE_AFTER_ROWS = 200;
const ESTIMATED_ROW_HEIGHT = 37;
/** Leaves room for content beside an outer cell's gutter. */
const MIN_COLUMN_WIDTH = 64;
const RESIZE_STEP = 16;
const ACTIONS_COLUMN = '$actions';
/** Rows that PageUp and PageDown move by. */
const PAGE_ROWS = 10;

const sortLabels: Record<
  TableColumnKind,
  Record<TableSortDirection, string>
> = {
  text: { ascending: 'Sort A to Z', descending: 'Sort Z to A' },
  number: {
    ascending: 'Sort smallest first',
    descending: 'Sort largest first',
  },
  datetime: { ascending: 'Sort oldest first', descending: 'Sort newest first' },
};

/**
 * A data table that reads like the charts beside it: values format and count
 * the same way, number columns can draw bars, changes, and totals, and rows link
 * to charts by category or time. Sorting, paging, and windowed scrolling are
 * built in; filtering stays with the rows you pass.
 *
 * It is a grid with one tab stop: arrow keys, Home, End, and Page Up and Down move
 * between cells, Enter runs a row's primary action, Shift+F10 opens a cell's menu,
 * and copying a focused cell copies its value. Drag a header's edge, or press
 * Shift with an arrow key on it, to resize a column.
 * @example
 * <Table
 *   ariaLabel="Accounts"
 *   rows={accounts}
 *   id="id"
 *   columns={[
 *     { id: 'name', label: 'Account', value: 'name' },
 *     { id: 'arr', label: 'ARR', type: 'number', value: 'arr', valueFormat: { kind: 'currency', currency: 'USD' }, bar: true, total: 'sum' },
 *   ]}
 *   pagination={{ pageSize: 10 }}
 * />
 */
export function Table<Row>({
  ariaLabel,
  rows: suppliedRows,
  id: idField,
  columns,
  defaultSort,
  sort: sortProp,
  onSortChange,
  orderLabel,
  highlight,
  defaultColumnVisibility,
  columnVisibility: columnVisibilityProp,
  onColumnVisibilityChange,
  pagination = false,
  limit,
  page: pageProp,
  onPageChange,
  itemActions,
  menu: cellMenu,
  columnMenu,
  link,
  timeZone = 'UTC',
  locale = 'en-US',
  skeletonRows,
  loading = false,
  empty,
  ref,
  className,
}: TableProps<Row>) {
  const readId = useMemo(() => fieldReader(idField), [idField]);
  const rows = useShownItems(ariaLabel, 'rows', suppliedRows, (row, unique) => {
    const key = readId(row);
    return typeof key === 'number' && !Number.isFinite(key)
      ? 'with a non-finite key'
      : unique(String(key));
  });
  const columnIds = columns.map(column => column.id);
  const validColumns =
    columnIds.every(columnId => !!columnId.trim()) &&
    new Set(columnIds).size === columnIds.length;
  const pageSizeValid =
    !pagination ||
    (Number.isSafeInteger(pagination.pageSize) && pagination.pageSize >= 1);
  const limitValid =
    limit === undefined || (Number.isSafeInteger(limit) && limit >= 1);
  const firstColumn = columns[0];
  useAuthoringWarning(
    ariaLabel,
    [
      !validColumns && 'Table column IDs must be nonempty and unique.',
      firstColumn.type === 'number' &&
        firstColumn.total &&
        'The first table column names the totals row, so its total is not shown; move it after the first column.',
      !pageSizeValid &&
        'Table pagination.pageSize must be a positive integer; showing 10 rows per page.',
      !limitValid &&
        'Table limit must be a positive integer; showing every row.',
    ]
      .filter(Boolean)
      .join(' ') || undefined
  );

  const collator = useMemo(
    () => new Intl.Collator(locale, { numeric: true, sensitivity: 'base' }),
    [locale]
  );
  const everyColumn = useMemo(
    () => prepareColumns(columns, rows, { timeZone, locale, highlight }),
    [columns, rows, timeZone, locale, highlight]
  );

  // Low-priority columns step aside on narrow tables until shown again.
  const rootRef = useRef<ComponentRef<'div'>>(null);
  const narrow = useNarrow(rootRef);
  const [ownVisibility, setOwnVisibility] = useState<TableColumnVisibility>(
    defaultColumnVisibility ?? {}
  );
  const visibility = columnVisibilityProp ?? ownVisibility;
  // An open menu can change several columns, each on top of the last.
  const latestVisibility = useRef(visibility);
  useLayoutEffect(() => {
    latestVisibility.current = visibility;
  });
  function setColumnsShown(ids: readonly string[], shown: boolean) {
    const next = {
      ...latestVisibility.current,
      ...Object.fromEntries(ids.map(id => [id, shown])),
    };
    if (columnVisibilityProp === undefined) setOwnVisibility(next);
    onColumnVisibilityChange?.(next);
  }
  const prepared = useMemo(
    () =>
      everyColumn.filter(
        (column, index) =>
          index === 0 ||
          (visibility[column.id] ?? !(narrow && column.priority === 'low'))
      ),
    [everyColumn, visibility, narrow]
  );

  const [ownSort, setOwnSort] = useState<TableSort | null>(defaultSort ?? null);
  const sort = sortProp === undefined ? ownSort : sortProp;
  const [ownPage, setOwnPage] = useState(0);
  const requestedPage = pageProp ?? ownPage;
  function setPage(next: number) {
    if (pageProp === undefined) setOwnPage(next);
    onPageChange?.(next);
  }
  function setSort(next: TableSort | null) {
    if (sortProp === undefined) setOwnSort(next);
    onSortChange?.(next);
    setPage(0);
  }

  const sortColumn = sort
    ? prepared.find(column => column.id === sort.column && column.read)
    : undefined;
  const sortDirection = sortColumn && sort ? sort.direction : undefined;
  const order = useMemo(() => {
    const positions = rows.map((_, index) => index);
    if (!sortColumn?.read || !sortDirection) return positions;
    const values = normalizeColumn(
      sortColumn.kind,
      rows.map(sortColumn.read),
      timeZone
    );
    return positions.sort((a, b) =>
      compareRows(values, a, b, sortDirection, collator)
    );
  }, [rows, sortColumn, sortDirection, timeZone, collator]);

  const pageSize = !pagination
    ? null
    : pageSizeValid
      ? pagination.pageSize
      : 10;
  const pageCount = pageSize
    ? Math.max(1, Math.ceil(order.length / pageSize))
    : 1;
  const page = Math.max(0, Math.min(requestedPage, pageCount - 1));
  const start = pageSize ? page * pageSize : 0;
  const end = pageSize
    ? start + pageSize
    : limitValid && limit !== undefined
      ? limit
      : order.length;
  const shown = useMemo(() => order.slice(start, end), [order, start, end]);
  // Pages reach every row; a limit hides the rest.
  const rowCount = pageSize ? order.length : shown.length;

  const someRowHasActions = useMemo(
    () => !!itemActions && rows.some(row => itemActions(row).length > 0),
    [itemActions, rows]
  );
  const hasActions = !!itemActions && (loading || someRowHasActions);
  const cellCount = prepared.length + (hasActions ? 1 : 0);
  const hasTotals = prepared.some(column => column.total !== undefined);
  const scrolling = !pageSize && shown.length > SCROLL_AFTER_ROWS;

  const tableRef = useRef<ComponentRef<'table'>>(null);
  const setTableRef = useCallback(
    (element: ComponentRef<'table'> | null) => {
      tableRef.current = element;
      if (typeof ref === 'function') return ref(element);
      if (ref) ref.current = element;
    },
    [ref]
  );
  const rowWindow = useRowWindow(tableRef, loading ? 0 : shown.length);
  useHeaderInset(tableRef, scrolling);
  const scrollGuard = useScrollGuard(scrolling);
  const edges = useHorizontalEdges(tableRef);
  const resize = useColumnWidths(tableRef, prepared, hasActions);

  // Linked charts: the row under the pointer, and the series of a number column.
  const store = link ? chartLinkStore(link) : undefined;
  const linkState = useLinkState(store);
  const source = useId();
  const linkedKey =
    linkState.position && linkState.position.source !== source
      ? linkState.position.key
      : undefined;
  const linkedColumn = store ? linkState.series : null;
  // A linked column lights up by attribute, so pointing across columns redraws
  // no rows: only the cells drawn now, and those a scroll draws next.
  const linkedCol = prepared.findIndex(column => column.id === linkedColumn);
  useLayoutEffect(() => {
    const body = tableRef.current?.tBodies[0];
    if (!body) return;
    for (const cell of body.querySelectorAll('[data-linked-col]'))
      if (cell.getAttribute('data-col') !== String(linkedCol))
        cell.removeAttribute('data-linked-col');
    if (linkedCol >= 0)
      for (const cell of body.querySelectorAll(
        `tr > [data-col="${linkedCol}"]`
      ))
        cell.setAttribute('data-linked-col', '');
  });
  useEffect(
    () => () => {
      if (store?.read().position?.source === source)
        store.update({ position: null, series: null });
    },
    [store, source]
  );

  const rowLabel = useCallback(
    (row: Row) => prepared[0]?.text(row) || String(readId(row)),
    [prepared, readId]
  );
  const declaredMenu = useMemo(
    () => (row: Row, column: string) =>
      rowMenu(
        itemActions,
        cellMenu ? (item: Row) => cellMenu(item, column) : undefined
      )?.(row) ?? [],
    [itemActions, cellMenu]
  );

  // The grid has one tab stop: the active cell. A body row is known by its key,
  // so the tab stop follows it through sorting and new results; when its row
  // leaves, as a search narrows, it returns to the first row.
  const [active, setActive] = useState<ActiveCell>({ row: -1, col: 0 });
  const positionByKey = useMemo(
    () =>
      new Map(
        shown.map((index, position) => [
          String(readId(rows[index] as Row)),
          position,
        ])
      ),
    [shown, rows, readId]
  );
  const lastRow = loading || shown.length === 0 ? -1 : shown.length - 1;
  const footerRow = hasTotals && lastRow >= 0 ? shown.length : null;
  const followed =
    active.key === undefined
      ? active.row
      : (positionByKey.get(active.key) ?? 0);
  const activeCell: CellPosition = {
    row: Math.min(followed, footerRow ?? lastRow),
    col: Math.min(active.col, cellCount - 1),
  };
  function activate(position: CellPosition) {
    const row =
      position.row >= 0 && position.row < shown.length
        ? rowAt(position.row)
        : undefined;
    setActive({
      ...position,
      key: row === undefined ? undefined : String(readId(row)),
    });
  }
  const pendingFocus = useRef(false);
  function moveTo(next: CellPosition) {
    pendingFocus.current = true;
    activate(next);
  }
  // Focus follows a move once its row is drawn; a windowed row scrolls in first.
  useLayoutEffect(() => {
    if (!pendingFocus.current) return;
    const table = tableRef.current;
    if (!table) return;
    const target = cellTarget(table, activeCell);
    if (target) {
      pendingFocus.current = false;
      target.focus();
      revealPastStickyColumn(target);
      return;
    }
    const scrollport = table.parentElement;
    if (rowWindow && scrollport && activeCell.row >= 0) {
      scrollport.scrollTop =
        activeCell.row * rowWindow.rowHeight - scrollport.clientHeight / 2;
    }
  });

  // When the row at the top of a scrolled table leaves, as a search narrows the
  // rows, the table starts again from its first row.
  const topKey = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    const table = tableRef.current;
    const scrollport = table?.parentElement;
    if (!scrollport || !scrolling) return;
    if (topKey.current !== undefined && !positionByKey.has(topKey.current))
      scrollport.scrollTo({ top: 0 });
    const top =
      scrollport.scrollTop > 0
        ? rowAt(
            Math.floor(
              scrollport.scrollTop /
                (rowWindow?.rowHeight ?? ESTIMATED_ROW_HEIGHT)
            )
          )
        : undefined;
    topKey.current = top === undefined ? undefined : String(readId(top));
  });

  const menuHost = useMenu();
  const { copy, status: copyStatus } = useCopy();

  function tableText() {
    const shownColumns = prepared;
    return [
      shownColumns.map(column => column.label).join('\t'),
      ...order.map(index => {
        const row = rows[index] as Row;
        return shownColumns.map(column => column.text(row)).join('\t');
      }),
    ].join('\n');
  }
  function rowSummary(row: Row) {
    return prepared
      .map(column => `${column.label}: ${column.reading(row)}`)
      .join('\n');
  }
  function openCellMenu(
    row: Row,
    column: PreparedColumn<Row> | undefined,
    origin: HTMLElement,
    anchor: MenuAnchor
  ) {
    const label = rowLabel(row);
    const value = column?.text(row);
    const sections = filledSections([
      ...declaredMenu(row, column?.id ?? ACTIONS_COLUMN),
      ...copyEntries(copy, {
        label: value || label,
        summary: `${ariaLabel} · ${label}\n${rowSummary(row)}`,
        summaryDetail: 'Every column',
        table: tableText,
      }),
    ]);
    menuHost.open({
      origin,
      anchor,
      label,
      sections: withOrigin(sections, origin),
    });
  }
  function openColumnMenu(
    column: PreparedColumn<Row>,
    origin: HTMLElement,
    anchor: MenuAnchor = origin
  ) {
    const direction = sortColumn?.id === column.id ? sortDirection : undefined;
    const sortEntries: MenuAction[] = column.read
      ? [
          // The order of `rows` comes first when it has a name, such as "Best match".
          ...(orderLabel
            ? [
                {
                  id: '$sort-none',
                  label: orderLabel,
                  icon: <AppIcon name={sortColumn ? 'reset' : 'check'} />,
                  onSelect: () => setSort(null),
                },
              ]
            : []),
          ...(['ascending', 'descending'] as const).map(option => ({
            id: `$sort-${option}`,
            label: sortLabels[column.kind][option],
            icon: (
              <AppIcon
                name={
                  direction === option
                    ? 'check'
                    : option === 'ascending'
                      ? 'sortAscending'
                      : 'sortDescending'
                }
              />
            ),
            onSelect: () => setSort({ column: column.id, direction: option }),
          })),
          ...(direction && !orderLabel
            ? [
                {
                  id: '$sort-clear',
                  label: 'Clear sort',
                  icon: <AppIcon name="close" />,
                  onSelect: () => setSort(null),
                },
              ]
            : []),
        ]
      : [];
    const hidden = everyColumn.filter(item => !prepared.includes(item));
    // The menu goes with the header it hangs from, and focus moves to the
    // header that takes its place.
    function hideThisColumn() {
      menuHost.close();
      activate({ row: -1, col: prepared.indexOf(column) });
      setColumnsShown([column.id], false);
      // The open menu made the page inert, so focus waits until it is gone.
      requestAnimationFrame(() =>
        tableRef.current
          ?.querySelector<HTMLElement>('[data-cell-target][tabindex="0"]')
          ?.focus({ preventScroll: true })
      );
    }
    const visibilityEntries: MenuEntry[] = [
      ...(column.id === everyColumn[0]?.id
        ? []
        : [
            {
              id: '$hide-column',
              label: 'Hide column',
              icon: <AppIcon name="hide" />,
              onSelect: hideThisColumn,
            },
          ]),
      ...(hidden.length
        ? [
            {
              id: '$show-columns',
              label: showColumnsLabel(hidden),
              icon: <AppIcon name="show" />,
              onSelect: () =>
                setColumnsShown(
                  hidden.map(item => item.id),
                  true
                ),
            },
          ]
        : []),
      ...(everyColumn.length > 1
        ? [
            {
              kind: 'submenu' as const,
              id: '$columns',
              label: 'Columns',
              icon: <AppIcon name="columns" />,
              sections: [
                {
                  kind: 'checkboxes' as const,
                  items: everyColumn.map((item, index) => ({
                    id: item.id,
                    label: item.label,
                    checked: prepared.includes(item),
                    disabled: index === 0,
                  })),
                  onChange: (id: string, shown: boolean) =>
                    id === column.id && !shown
                      ? hideThisColumn()
                      : setColumnsShown([id], shown),
                },
              ],
            },
          ]
        : []),
    ];
    menuHost.open({
      origin,
      anchor,
      label: column.label,
      sections: withOrigin(
        filledSections([
          sortEntries,
          ...(columnMenu?.(column.id) ?? []),
          visibilityEntries,
          resize.widths
            ? [
                {
                  id: '$reset-widths',
                  label: 'Reset column widths',
                  icon: <AppIcon name="reset" />,
                  onSelect: resize.reset,
                },
              ]
            : [],
        ]),
        origin
      ),
    });
  }

  function hasColumnMenu(column: PreparedColumn<Row>) {
    return !!column.read || !!columnMenu || everyColumn.length > 1;
  }

  function rowAt(position: number): Row | undefined {
    const index = shown[position];
    return index === undefined ? undefined : rows[index];
  }

  function onKeyDown(event: KeyboardEvent<ComponentRef<'table'>>) {
    const table = tableRef.current;
    if (!table) return;
    const rtl = getComputedStyle(table).direction === 'rtl';
    const limits = { lastRow: footerRow ?? lastRow, lastCol: cellCount - 1 };
    // The grid holds focus itself while its active row is scrolled out of the
    // drawn window; arrows bring that row back.
    if (event.target === table) {
      const next = nextCell(event, activeCell, limits, rtl);
      if (!next) return;
      event.preventDefault();
      moveTo(next);
      return;
    }
    const cell = (event.target as Element).closest<HTMLElement>('[data-col]');
    if (!cell) return;
    const position = positionOf(cell);
    if (!position) return;
    const target = cellTarget(table, position);
    // Focus inside a cell's own controls leaves keys to them, except Escape.
    if (target !== event.target) {
      if (event.key === 'Escape' && target) {
        event.preventDefault();
        target.focus();
      }
      return;
    }
    const row = position.row >= 0 ? rowAt(position.row) : undefined;
    const column = prepared[position.col];
    if (position.row === -1 && event.shiftKey && column) {
      const grow = rtl ? 'ArrowLeft' : 'ArrowRight';
      const shrink = rtl ? 'ArrowRight' : 'ArrowLeft';
      const delta =
        event.key === grow
          ? RESIZE_STEP
          : event.key === shrink
            ? -RESIZE_STEP
            : 0;
      if (delta) {
        event.preventDefault();
        resize.adjust(column.id, delta);
        return;
      }
    }
    if (
      position.row === -1 &&
      column &&
      hasColumnMenu(column) &&
      isContextMenuKey(event)
    ) {
      event.preventDefault();
      openColumnMenu(column, target);
      return;
    }
    if (row !== undefined && position.row < shown.length) {
      if (isContextMenuKey(event)) {
        event.preventDefault();
        openCellMenu(row, column, target, target);
        return;
      }
      if (event.key === 'Enter' || event.key === 'F2') {
        const primary =
          event.key === 'Enter'
            ? primaryAction(actionSections(itemActions?.(row) ?? []))
            : undefined;
        if (primary) {
          event.preventDefault();
          runAction(primary, target);
          return;
        }
        const inner = cell.querySelector<HTMLElement>(focusableSelector);
        if (inner) {
          event.preventDefault();
          inner.focus();
        } else if (hasActions && column === undefined) {
          event.preventDefault();
          openCellMenu(row, column, target, target);
        }
        return;
      }
    }
    const next = nextCell(event, position, limits, rtl);
    if (!next) return;
    event.preventDefault();
    moveTo(next);
  }

  // Whether focus is in the grid, to keep it there when the windowed row that
  // held it scrolls away and unmounts.
  const focusInside = useRef(false);
  function onBlur(event: FocusEvent<ComponentRef<'table'>>) {
    if (!event.target.isConnected) return;
    focusInside.current =
      tableRef.current?.contains(event.relatedTarget) ?? false;
  }
  useLayoutEffect(() => {
    const active = document.activeElement;
    if (focusInside.current && (!active || active === document.body))
      tableRef.current?.focus({ preventScroll: true });
  });

  function onFocus(event: FocusEvent<ComponentRef<'table'>>) {
    const table = tableRef.current;
    if (!table) return;
    focusInside.current = true;
    // The table itself takes focus only when an app sends it there, such as
    // after clearing filters: the active cell stands in for it.
    if (event.target === table) {
      cellTarget(table, activeCell)?.focus();
      return;
    }
    const cell = (event.target as Element).closest<HTMLElement>('[data-col]');
    const position = cell && positionOf(cell);
    if (position && cellTarget(table, position) === event.target)
      activate(position);
  }

  function onCopy(event: ClipboardEvent<ComponentRef<'table'>>) {
    // A selection copies as usual; a focused cell copies its value.
    if (!window.getSelection()?.isCollapsed) return;
    const cell = (event.target as Element).closest<HTMLElement>('[data-col]');
    const position = cell && positionOf(cell);
    const row = position && position.row >= 0 ? rowAt(position.row) : undefined;
    const column = position ? prepared[position.col] : undefined;
    if (!position || !column) return;
    const text =
      position.row === -1
        ? column.label
        : row === undefined
          ? column.totalText
          : column.text(row);
    if (!text) return;
    event.preventDefault();
    event.clipboardData.setData('text/plain', text);
  }

  function onContextMenu(event: MouseEvent<ComponentRef<'table'>>) {
    const cell = (event.target as Element).closest<HTMLElement>('[data-col]');
    const position = cell && positionOf(cell);
    if (!cell || !position) return;
    const row = position.row >= 0 ? rowAt(position.row) : undefined;
    const column = prepared[position.col];
    const table = tableRef.current;
    const origin = (table && cellTarget(table, position)) ?? cell;
    const point = { x: event.clientX, y: event.clientY };
    if (row !== undefined) openCellMenu(row, column, origin, point);
    else if (position.row === -1 && column && hasColumnMenu(column))
      openColumnMenu(column, origin, point);
    else return;
    event.preventDefault();
    activate(position);
  }

  function onPointerOver(event: PointerEvent<ComponentRef<'table'>>) {
    if (!store) return;
    const cell = (event.target as Element).closest<HTMLElement>('[data-col]');
    const position = cell && positionOf(cell);
    const row = position && position.row >= 0 ? rowAt(position.row) : undefined;
    const column = position ? prepared[position.col] : undefined;
    const key = row === undefined ? undefined : prepared[0]?.linkKey(row);
    store.update({
      position: key === undefined ? null : { source, key },
      series: column?.kind === 'number' ? column.id : null,
    });
  }
  function onPointerLeave() {
    if (!store) return;
    if (store.read().position?.source === source)
      store.update({ position: null, series: null });
    else store.update({ series: null });
  }

  const skeletonCount = Math.min(
    100,
    Math.max(0, Math.trunc(skeletonRows ?? limit ?? pageSize ?? 5) || 0)
  );
  const rendered = rowWindow
    ? shown.slice(rowWindow.start, rowWindow.end)
    : shown;
  const firstRendered = rowWindow?.start ?? 0;
  // Without a drawn active cell, the grid itself is the tab stop.
  const activeDrawn =
    !rowWindow ||
    activeCell.row < 0 ||
    activeCell.row === footerRow ||
    (activeCell.row >= rowWindow.start && activeCell.row < rowWindow.end);
  const rowIndexOffset = start + 2;

  return (
    <div
      ref={rootRef}
      className={classNames('altertable-table', className)}
      data-resized={resize.widths ? '' : undefined}
    >
      <div
        ref={scrollGuard}
        className="altertable-table-scroll"
        data-scroll={scrolling ? 'vertical' : undefined}
        data-fade-start={edges.start}
        data-fade-end={edges.end}
      >
        <table
          ref={setTableRef}
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-to-interactive-role -- The ARIA grid pattern: cells take focus and open menus.
          role="grid"
          aria-label={ariaLabel}
          aria-readonly="true"
          aria-busy={loading || undefined}
          aria-rowcount={
            loading ? undefined : rowCount + 1 + (footerRow !== null ? 1 : 0)
          }
          aria-colcount={cellCount}
          tabIndex={activeDrawn ? -1 : 0}
          className="altertable-table-grid"
          style={
            resize.widths
              ? {
                  width: resize.totalWidth,
                  minWidth: '100%',
                  tableLayout: 'fixed',
                }
              : undefined
          }
          onKeyDown={onKeyDown}
          onFocus={onFocus}
          onBlur={onBlur}
          onCopy={onCopy}
          onContextMenu={onContextMenu}
          onPointerOver={store ? onPointerOver : undefined}
          onPointerLeave={store ? onPointerLeave : undefined}
        >
          {resize.widths && (
            <colgroup>
              {/* The last column takes what is left, so rows always reach the edge. */}
              {prepared.slice(0, hasActions ? undefined : -1).map(column => (
                <col
                  key={column.id}
                  style={{ width: resize.widths?.[column.id] }}
                />
              ))}
              <col />
            </colgroup>
          )}
          <thead>
            <tr aria-rowindex={1} data-position={-1}>
              {prepared.map((column, col) => (
                <TableHeaderCell
                  key={column.id}
                  column={column}
                  col={col}
                  active={activeCell.row === -1 && activeCell.col === col}
                  direction={
                    sortColumn?.id === column.id ? sortDirection : undefined
                  }
                  linked={linkedColumn === column.id}
                  hiddenAfter={hiddenAfter(everyColumn, prepared, col)}
                  onShowColumns={ids => setColumnsShown(ids, true)}
                  menuable={hasColumnMenu(column)}
                  onOpenMenu={origin => openColumnMenu(column, origin)}
                  onResizeStart={event => resize.start(column.id, event)}
                  onResetWidths={resize.reset}
                />
              ))}
              {hasActions && (
                <th
                  scope="col"
                  data-col={prepared.length}
                  data-cell-target=""
                  tabIndex={
                    activeCell.row === -1 && activeCell.col === prepared.length
                      ? 0
                      : -1
                  }
                  data-atbl-focus="inset"
                  className="altertable-table-actions"
                >
                  <span className="altertable-sr-only">Actions</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody aria-hidden={loading || undefined}>
            {loading ? (
              Array.from({ length: skeletonCount }, (_, index) => (
                <tr key={index}>
                  {prepared.map(column => (
                    <td key={column.id} data-type={column.dataType}>
                      <Skeleton style={{ width: '70%', height: '1lh' }} />
                    </td>
                  ))}
                  {/* oxlint-disable-next-line jsx-a11y/control-has-associated-label -- Hidden placeholder; rows are loading. */}
                  {hasActions && <td />}
                </tr>
              ))
            ) : shown.length === 0 ? (
              <tr className="altertable-table-empty-row" data-position={0}>
                <td
                  colSpan={cellCount}
                  data-col={0}
                  className="altertable-table-empty"
                >
                  {empty ?? <p>No data</p>}
                </td>
              </tr>
            ) : (
              <>
                {rowWindow &&
                  spacer(
                    rowWindow.start * rowWindow.rowHeight,
                    cellCount,
                    'before'
                  )}
                {rendered.map((index, offset) => {
                  const row = rows[index] as Row;
                  const position = firstRendered + offset;
                  const key = prepared[0]?.linkKey(row);
                  return (
                    <TableBodyRow
                      key={String(readId(row))}
                      row={row}
                      position={position}
                      rowIndex={rowIndexOffset + position}
                      columns={prepared}
                      activeCol={
                        activeCell.row === position ? activeCell.col : -1
                      }
                      linked={
                        linkedKey !== undefined &&
                        key !== undefined &&
                        key === linkedKey
                      }
                      actions={hasActions ? itemActions : undefined}
                      label={rowLabel}
                    />
                  );
                })}
                {rowWindow &&
                  spacer(
                    (shown.length - rowWindow.end) * rowWindow.rowHeight,
                    cellCount,
                    'after'
                  )}
              </>
            )}
          </tbody>
          {footerRow !== null && (
            <tfoot>
              <tr
                aria-rowindex={rowCount + 2}
                data-position={footerRow}
                className="altertable-table-totals"
              >
                {prepared.map((column, col) => {
                  const tabIndex =
                    activeCell.row === footerRow && activeCell.col === col
                      ? 0
                      : -1;
                  if (col === 0)
                    return (
                      <th
                        key={column.id}
                        scope="row"
                        data-col={col}
                        data-cell-target=""
                        data-atbl-focus="inset"
                        tabIndex={tabIndex}
                      >
                        {prepared.some(item => item.total === 'sum')
                          ? 'Total'
                          : 'Average'}
                      </th>
                    );
                  return (
                    <td
                      key={column.id}
                      data-col={col}
                      data-cell-target=""
                      data-type={column.dataType}
                      data-atbl-focus="inset"
                      tabIndex={tabIndex}
                    >
                      {/* Read aloud alone, a total names what it adds up. */}
                      {column.total && (
                        <span className="altertable-sr-only">
                          {column.total === 'sum' ? 'Total' : 'Average'}{' '}
                          {column.label}:{' '}
                        </span>
                      )}
                      {column.total === 'average' &&
                        prepared.some(item => item.total === 'sum') && (
                          <span
                            className="altertable-table-total-kind"
                            aria-hidden="true"
                          >
                            avg{' '}
                          </span>
                        )}
                      {column.total && !column.totalText ? (
                        <Missing />
                      ) : (
                        column.totalText
                      )}
                    </td>
                  );
                })}
                {hasActions && (
                  // oxlint-disable-next-line jsx-a11y/control-has-associated-label -- Rows have no total action; the empty cell keeps the grid rectangular.
                  <td
                    data-col={prepared.length}
                    data-cell-target=""
                    data-atbl-focus="inset"
                    tabIndex={
                      activeCell.row === footerRow &&
                      activeCell.col === prepared.length
                        ? 0
                        : -1
                    }
                  />
                )}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {pageSize && pageCount > 1 && !loading && (
        <nav className="altertable-table-pagination" aria-label="Table pages">
          <span className="altertable-table-pagination-range">
            {formatCount(start + 1)}–{formatCount(start + shown.length)} of{' '}
            {formatCount(order.length)} {pluralize(order.length, 'result')}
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
                onClick={() => setPage(page - 1)}
              >
                <AppIcon name="previousMonth" size={16} />
              </Button>
            </Tooltip>
            <Tooltip content="Next page">
              <Button
                size="icon-compact"
                aria-label="Next page"
                disabled={page >= pageCount - 1}
                onClick={() => setPage(page + 1)}
              >
                <AppIcon name="nextMonth" size={16} />
              </Button>
            </Tooltip>
          </span>
        </nav>
      )}
      {menuHost.node}
      {copyStatus}
    </div>
  );
}

/** A row position: -1 is the header row; the footer follows the last body row. */
type CellPosition = { row: number; col: number };
/** The active cell, with its body row's key to follow that row as rows change. */
type ActiveCell = CellPosition & { key?: string };

const focusableSelector =
  'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([data-col])';

function positionOf(cell: Element): CellPosition | null {
  const row = cell.closest('[data-position]')?.getAttribute('data-position');
  const col = cell.getAttribute('data-col');
  if (row === null || row === undefined || col === null) return null;
  return { row: Number(row), col: Number(col) };
}

/** The element that takes focus for a cell: its header button, or the cell. */
function cellTarget(
  table: ComponentRef<'table'>,
  { row, col }: CellPosition
): HTMLElement | null {
  const cell = table.querySelector<HTMLElement>(
    `[data-position="${row}"] > [data-col="${col}"]`
  );
  if (!cell) return null;
  return cell.hasAttribute('data-cell-target')
    ? cell
    : cell.querySelector<HTMLElement>('[data-cell-target]');
}

/** Where a navigation key moves, as in a spreadsheet; null for other keys. */
function nextCell(
  event: KeyboardEvent,
  { row, col }: CellPosition,
  { lastRow, lastCol }: { lastRow: number; lastCol: number },
  rtl: boolean
): CellPosition | null {
  const control = event.ctrlKey || event.metaKey;
  // Arrows follow the screen, so right-to-left tables mirror them.
  const key =
    rtl && event.key === 'ArrowLeft'
      ? 'ArrowRight'
      : rtl && event.key === 'ArrowRight'
        ? 'ArrowLeft'
        : event.key;
  switch (key) {
    case 'ArrowUp':
      return { row: Math.max(-1, row - 1), col };
    case 'ArrowDown':
      return { row: Math.min(lastRow, row + 1), col };
    case 'ArrowLeft':
      return { row, col: Math.max(0, col - 1) };
    case 'ArrowRight':
      return { row, col: Math.min(lastCol, col + 1) };
    case 'Home':
      return control ? { row: -1, col: 0 } : { row, col: 0 };
    case 'End':
      return control ? { row: lastRow, col: lastCol } : { row, col: lastCol };
    case 'PageUp':
      return { row: Math.max(-1, row - PAGE_ROWS), col };
    case 'PageDown':
      return { row: Math.min(lastRow, row + PAGE_ROWS), col };
    default:
      return null;
  }
}

type PreparedColumn<Row> = {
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

const calendarDay = /^\d{4}-\d{2}-\d{2}$/;

/** Readers, formatters, bar scales, and totals for each column, once per rows. */
function prepareColumns<Row>(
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
          ? formatDate(typeof value === 'string' ? value : null, {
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
              ? Date.parse(`${value}T00:00:00Z`)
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
function Missing() {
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
  return (
    <span className="altertable-table-number" data-zero={zero || undefined}>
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
        {missing ? <Missing /> : text}
      </span>
    </span>
  );
}

function showColumnsLabel(columns: readonly { label: string }[]) {
  return columns.length === 1
    ? `Show “${columns[0]?.label}”`
    : `Show ${formatCount(columns.length)} hidden columns`;
}

/** The hidden columns between a shown one and the next. */
function hiddenAfter<Row>(
  columns: readonly PreparedColumn<Row>[],
  shown: readonly PreparedColumn<Row>[],
  col: number
): readonly PreparedColumn<Row>[] {
  if (columns.length === shown.length) return [];
  const next = shown[col + 1];
  return columns.slice(
    columns.indexOf(shown[col] as PreparedColumn<Row>) + 1,
    next ? columns.indexOf(next) : undefined
  );
}

type TableHeaderCellProps<Row> = {
  column: PreparedColumn<Row>;
  col: number;
  active: boolean;
  direction: TableSortDirection | undefined;
  linked: boolean;
  hiddenAfter: readonly PreparedColumn<Row>[];
  onShowColumns: (ids: readonly string[]) => void;
  menuable: boolean;
  onOpenMenu: (origin: HTMLElement) => void;
  onResizeStart: (event: PointerEvent<HTMLElement>) => void;
  onResetWidths: () => void;
};

/** A column header whose label opens the column's menu and shows its sort. */
function TableHeaderCell<Row>({
  column,
  col,
  active,
  direction,
  linked,
  hiddenAfter,
  onShowColumns,
  menuable,
  onOpenMenu,
  onResizeStart,
  onResetWidths,
}: TableHeaderCellProps<Row>) {
  const resizeHandle = (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- Pointer-only; keyboard users press Shift with an arrow key on the header.
    <span
      aria-hidden="true"
      className="altertable-table-resize"
      onPointerDown={onResizeStart}
      onDoubleClick={onResetWidths}
    />
  );
  // Marks where columns are hidden. Pointer-only, as the header menus show them too.
  const hiddenMarker = hiddenAfter.length > 0 && (
    <span aria-hidden="true" className="altertable-table-hidden-columns">
      <Tooltip content={showColumnsLabel(hiddenAfter)} placement="top">
        <button
          type="button"
          tabIndex={-1}
          // The marker leaves once pressed, so focus stays where it was.
          onMouseDown={event => event.preventDefault()}
          onClick={() => onShowColumns(hiddenAfter.map(item => item.id))}
        >
          <AppIcon name="hiddenColumns" size={12} />
        </button>
      </Tooltip>
    </span>
  );
  if (!menuable)
    return (
      <th
        scope="col"
        data-col={col}
        data-type={column.dataType}
        data-linked={linked || undefined}
        data-cell-target=""
        data-atbl-focus="inset"
        tabIndex={active ? 0 : -1}
        aria-keyshortcuts="Shift+ArrowLeft Shift+ArrowRight"
      >
        {column.header}
        {resizeHandle}
      </th>
    );
  const button = (
    <button
      type="button"
      className="altertable-table-header-button"
      data-cell-target=""
      data-atbl-focus="ring"
      data-atbl-control="action"
      data-sorted={direction}
      data-described={column.description ? '' : undefined}
      aria-haspopup="menu"
      aria-keyshortcuts="Shift+ArrowLeft Shift+ArrowRight"
      tabIndex={active ? 0 : -1}
      onClick={event => onOpenMenu(event.currentTarget)}
    >
      <span className="altertable-table-header-label">{column.header}</span>
      {direction && (
        <AppIcon
          name={direction === 'ascending' ? 'sortAscending' : 'sortDescending'}
          size={12}
        />
      )}
      <AppIcon
        name="disclosure"
        size={12}
        className="altertable-table-header-chevron"
      />
    </button>
  );
  return (
    <th
      scope="col"
      data-col={col}
      data-type={column.dataType}
      data-linked={linked || undefined}
      aria-sort={direction}
      className="altertable-table-column-header"
    >
      {column.description ? (
        <Tooltip content={column.description} placement="top">
          {button}
        </Tooltip>
      ) : (
        button
      )}
      {resizeHandle}
      {hiddenMarker}
    </th>
  );
}

type TableBodyRowProps<Row> = {
  row: Row;
  position: number;
  rowIndex: number;
  columns: readonly PreparedColumn<Row>[];
  /** The active cell's column in this row, or -1. */
  activeCol: number;
  linked: boolean;
  actions: ItemActions<Row> | undefined;
  label: (row: Row) => string;
};

/** Memoized, so pointing at one row in a linked chart redraws only two rows. */
const TableBodyRow = memo(function TableBodyRow<Row>({
  row,
  position,
  rowIndex,
  columns,
  activeCol,
  linked,
  actions,
  label,
}: TableBodyRowProps<Row>) {
  return (
    <tr
      data-row=""
      data-position={position}
      data-linked={linked || undefined}
      aria-rowindex={rowIndex}
    >
      {columns.map((column, col) => {
        const props = {
          'data-col': col,
          'data-type': column.dataType,
          'data-cell-target': '',
          'data-atbl-focus': 'inset',
          tabIndex: activeCol === col ? 0 : -1,
        };
        return col === 0 ? (
          <th key={column.id} scope="row" {...props}>
            {column.content(row)}
          </th>
        ) : (
          <td key={column.id} {...props}>
            {column.content(row)}
          </td>
        );
      })}
      {actions && (
        <td
          data-col={columns.length}
          data-cell-target=""
          data-atbl-focus="inset"
          tabIndex={activeCol === columns.length ? 0 : -1}
          className="altertable-table-actions"
        >
          <ExplorationActionControl
            actions={actions(row)}
            ariaLabel={label(row)}
            tabIndex={-1}
          />
        </td>
      )}
    </tr>
  );
}) as <Row>(props: TableBodyRowProps<Row>) => ReactNode;

/** Focus scrolls a cell into the scrollport, where the sticky first column can
 * still cover it; this scrolls it out from under that column. */
function revealPastStickyColumn(target: HTMLElement) {
  const sticky = target.closest('tr')?.firstElementChild;
  const scrollport = target.closest('table')?.parentElement;
  if (!sticky || !scrollport || sticky.contains(target)) return;
  const covering = sticky.getBoundingClientRect();
  const cell = target.getBoundingClientRect();
  const rtl = getComputedStyle(scrollport).direction === 'rtl';
  const overlap = rtl ? cell.right - covering.left : covering.right - cell.left;
  if (overlap > 0) scrollport.scrollLeft += rtl ? overlap : -overlap;
}

/** Keeps the scroll height of rows outside the drawn window. */
function spacer(height: number, colSpan: number, position: string) {
  return (
    height > 0 && (
      <tr key={position} aria-hidden="true" className="altertable-table-spacer">
        {/* oxlint-disable-next-line jsx-a11y/control-has-associated-label -- An empty, hidden spacer has no content to label. */}
        <td colSpan={colSpan} style={{ height }} />
      </tr>
    )
  );
}

function useLinkState(store: ChartLinkStore | undefined) {
  return useSyncExternalStore(
    store?.subscribe ?? noSubscribe,
    () => store?.read() ?? idleLink,
    () => idleLink
  );
}
const idleLink = { position: null, series: null, zoom: null } as const;
function noSubscribe() {
  return () => {};
}

/** Below this width, low-priority columns hide so the rest stay readable. */
const NARROW_TABLE_WIDTH = 600;

/** Whether the table's frame is narrower than `NARROW_TABLE_WIDTH`. The frame's
 * width comes from the page, not the columns, so hiding one cannot flip it back. */
function useNarrow(root: RefObject<ComponentRef<'div'> | null>) {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setNarrow(entry.contentRect.width < NARROW_TABLE_WIDTH);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [root]);
  return narrow;
}

type RowWindow = { start: number; end: number; rowHeight: number };

/** The rows within one viewport of the visible scroll window, measured before paint. */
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

/** Starts the vertical scrollbar, and focus scrolling, below the sticky header. */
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

/** Which sides of a wide table have columns scrolled out of view. */
type Side = 'left' | 'right';

/** The physical side where columns hide past each inline edge, so styles need
 * no direction-dependent selectors. */
function useHorizontalEdges(table: RefObject<ComponentRef<'table'> | null>) {
  const [edges, setEdges] = useState<{ start?: Side; end?: Side }>({});
  useEffect(() => {
    const scrollport = table.current?.parentElement;
    const element = table.current;
    if (!scrollport || !element) return;
    const scrollElement = scrollport;
    function measure() {
      const rtl = getComputedStyle(scrollElement).direction === 'rtl';
      // Right-to-left scrolling counts down from 0.
      const position = Math.abs(scrollElement.scrollLeft);
      const start: Side | undefined =
        position > 0 ? (rtl ? 'right' : 'left') : undefined;
      const end: Side | undefined =
        position + scrollElement.clientWidth < scrollElement.scrollWidth - 1
          ? rtl
            ? 'left'
            : 'right'
          : undefined;
      setEdges(current =>
        current.start === start && current.end === end
          ? current
          : { start, end }
      );
    }
    measure();
    scrollport.addEventListener('scroll', measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(scrollport);
    observer.observe(element);
    return () => {
      scrollport.removeEventListener('scroll', measure);
      observer.disconnect();
    };
  }, [table]);
  return edges;
}

/** Column widths that readers set. The first change freezes every column at its
 * drawn width, so one column grows or shrinks without the others moving. */
function useColumnWidths<Row>(
  table: RefObject<ComponentRef<'table'> | null>,
  columns: readonly PreparedColumn<Row>[],
  hasActions: boolean
) {
  const [widths, setWidths] = useState<Readonly<Record<string, number>> | null>(
    null
  );
  const ids = columns.map(column => column.id);
  if (hasActions) ids.push(ACTIONS_COLUMN);
  // Columns that come or go reset the widths, which no longer fit them.
  const signature = ids.join('\n');
  const [widthsFor, setWidthsFor] = useState(signature);
  if (widthsFor !== signature) {
    setWidthsFor(signature);
    setWidths(null);
  }

  function measured(): Record<string, number> {
    if (widths) return { ...widths };
    const cells = table.current?.tHead?.rows[0]?.cells;
    const next: Record<string, number> = {};
    ids.forEach((id, index) => {
      next[id] = Math.round(cells?.[index]?.getBoundingClientRect().width ?? 0);
    });
    return next;
  }
  function setWidth(base: Record<string, number>, id: string, width: number) {
    setWidths({ ...base, [id]: Math.max(MIN_COLUMN_WIDTH, Math.round(width)) });
  }

  return {
    widths,
    totalWidth: widths
      ? ids.reduce((sum, id) => sum + (widths[id] ?? 0), 0)
      : undefined,
    reset: () => setWidths(null),
    adjust(id: string, delta: number) {
      const base = measured();
      setWidth(base, id, (base[id] ?? 0) + delta);
    },
    start(id: string, event: PointerEvent<HTMLElement>) {
      if (event.button !== 0) return;
      event.preventDefault();
      const base = measured();
      const startWidth = base[id] ?? 0;
      const startX = event.clientX;
      const direction =
        getComputedStyle(event.currentTarget).direction === 'rtl' ? -1 : 1;
      const handle = event.currentTarget;
      handle.setPointerCapture(event.pointerId);
      function onMove(move: globalThis.PointerEvent) {
        setWidth(base, id, startWidth + (move.clientX - startX) * direction);
      }
      function onEnd() {
        handle.removeEventListener('pointermove', onMove);
        handle.removeEventListener('pointerup', onEnd);
        handle.removeEventListener('pointercancel', onEnd);
      }
      handle.addEventListener('pointermove', onMove);
      handle.addEventListener('pointerup', onEnd);
      handle.addEventListener('pointercancel', onEnd);
    },
  };
}
