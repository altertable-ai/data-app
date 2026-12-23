import { formatCount, pluralize } from '@altertable/data-app/format';
import {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type ComponentRef,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
  type SyntheticEvent,
} from 'react';

import {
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
import { chartLinkStore, useLinkState, type ChartLink } from './chart-link.ts';
import { classNames } from './classNames.ts';
import {
  useAuthoringWarning,
  useShownItems,
  useTimeZone,
} from './data-warnings.ts';
import {
  actionSections,
  ExplorationActionControl,
  rowMenu,
  type ItemActions,
} from './ExplorationActionControl.tsx';
import {
  ControlIcon,
  CheckIcon,
  CloseIcon,
  ColumnsIcon,
  DisclosureIcon,
  HiddenColumnsIcon,
  HideIcon,
  NextPageIcon,
  PreviousPageIcon,
  ResetIcon,
  ShowIcon,
  SortAscendingIcon,
  SortDescendingIcon,
} from './icons.ts';
import { copyEntries, useCopy } from './item-menu.tsx';
import { type DataStateProps } from './Placeholder.tsx';
import { fieldReader, type RowField } from './row-field.ts';
import { useScrollGuard } from './scroll-guard.ts';
import { Skeleton } from './Skeleton.tsx';
import {
  Missing,
  prepareColumns,
  type PreparedColumn,
  type TableColumn,
} from './table-columns.tsx';
import {
  ACTIONS_COLUMN,
  ESTIMATED_ROW_HEIGHT,
  revealPastStickyColumn,
  useColumnWidths,
  useHeaderInset,
  useHorizontalEdges,
  useNarrow,
  useRowWindow,
} from './table-layout.ts';
import {
  compareRows,
  normalizeColumn,
  type TableColumnKind,
  type TableSort,
  type TableSortDirection,
} from './table-values.ts';
import { Tooltip } from './Tooltip.tsx';
import { useStaticMode } from './VisualizationProvider.tsx';

export type {
  TableCellState,
  TableColumn,
  TableDateTimeColumn,
  TableNumberColumn,
  TableTextColumn,
} from './table-columns.tsx';
export type {
  TableCellValue,
  TableSort,
  TableSortDirection,
} from './table-values.ts';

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
const RESIZE_STEP = 16;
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
  pagination: suppliedPagination = false,
  limit,
  page: pageProp,
  onPageChange,
  itemActions,
  menu: cellMenu,
  columnMenu,
  link,
  timeZone: suppliedTimeZone,
  locale = 'en-US',
  skeletonRows,
  loading = false,
  empty,
  ref,
  className,
}: TableProps<Row>) {
  // A capture cannot turn pages or scroll, so it shows every row.
  const staticMode = useStaticMode();
  const pagination = staticMode ? false : suppliedPagination;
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

  const timeZone = useTimeZone(ariaLabel, suppliedTimeZone);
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
  // A new sort returns to the first page, whoever changes it.
  const sortKey = sort ? `${sort.column}:${sort.direction}` : '';
  const [ownPage, setOwnPage] = useState({ page: 0, sortKey });
  if (ownPage.sortKey !== sortKey) setOwnPage({ page: 0, sortKey });
  const requestedPage = pageProp ?? ownPage.page;
  function setPage(next: number) {
    if (pageProp === undefined) setOwnPage({ page: next, sortKey });
    onPageChange?.(next);
  }
  function setSort(next: TableSort | null) {
    if (sortProp === undefined) setOwnSort(next);
    onSortChange?.(next);
    setPage(0);
  }

  const sortColumn = sort
    ? everyColumn.find(column => column.id === sort.column && column.read)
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
  const scrolling =
    !staticMode && !pageSize && shown.length > SCROLL_AFTER_ROWS;

  const tableRef = useRef<ComponentRef<'table'>>(null);
  const setTableRef = useCallback(
    (element: ComponentRef<'table'> | null) => {
      tableRef.current = element;
      if (typeof ref === 'function') return ref(element);
      if (ref) ref.current = element;
    },
    [ref]
  );
  const rowWindow = useRowWindow(
    tableRef,
    loading || staticMode ? 0 : shown.length
  );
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
  // The tab stop follows its column too, as others hide or show around it. When
  // its own column hides, the one that takes its place gets it.
  const followedCol =
    active.column === ACTIONS_COLUMN && hasActions
      ? prepared.length
      : prepared.findIndex(column => column.id === active.column);
  const activeCell: CellPosition = {
    row: Math.min(followed, footerRow ?? lastRow),
    col: followedCol >= 0 ? followedCol : Math.min(active.col, cellCount - 1),
  };
  /** A body row; none for the header, the footer, and an empty table. */
  function rowAt(position: number): Row | undefined {
    const index = shown[position];
    return index === undefined ? undefined : rows[index];
  }
  function activate(position: CellPosition) {
    const row = rowAt(position.row);
    setActive({
      ...position,
      key: row === undefined ? undefined : String(readId(row)),
      column: prepared[position.col]?.id ?? ACTIONS_COLUMN,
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

  function tableCells() {
    return [
      prepared.map(column => column.label),
      ...order.map(index => {
        const row = rows[index] as Row;
        return prepared.map(column => column.text(row));
      }),
    ];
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
    const sections = [
      ...declaredMenu(row, column?.id ?? ACTIONS_COLUMN),
      ...copyEntries(copy, {
        label: value || label,
        summary: `${ariaLabel} · ${label}\n${rowSummary(row)}`,
        summaryDetail: 'Every column',
        table: tableCells,
      }),
    ];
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
                  icon: (
                    <ControlIcon icon={sortColumn ? ResetIcon : CheckIcon} />
                  ),
                  onSelect: () => setSort(null),
                },
              ]
            : []),
          ...(['ascending', 'descending'] as const).map(option => ({
            id: `$sort-${option}`,
            label: sortLabels[column.kind][option],
            icon: (
              <ControlIcon
                icon={
                  direction === option
                    ? CheckIcon
                    : option === 'ascending'
                      ? SortAscendingIcon
                      : SortDescendingIcon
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
                  icon: <ControlIcon icon={CloseIcon} />,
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
      // oxlint-disable-next-line no-restricted-globals -- Focus restoration after a menu closes does not draw the table.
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
              icon: <ControlIcon icon={HideIcon} />,
              onSelect: hideThisColumn,
            },
          ]),
      ...(hidden.length
        ? [
            {
              id: '$show-columns',
              label: showColumnsLabel(hidden),
              icon: <ControlIcon icon={ShowIcon} />,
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
              icon: <ControlIcon icon={ColumnsIcon} />,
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
        [
          sortEntries,
          ...(columnMenu?.(column.id) ?? []),
          visibilityEntries,
          resize.widths
            ? [
                {
                  id: '$reset-widths',
                  label: 'Reset column widths',
                  icon: <ControlIcon icon={ResetIcon} />,
                  onSelect: resize.reset,
                },
              ]
            : [],
        ],
        origin
      ),
    });
  }

  function hasColumnMenu(column: PreparedColumn<Row>) {
    return !!column.read || !!columnMenu || everyColumn.length > 1;
  }

  /** The cell an event came from, with what it shows. */
  function cellOf(event: SyntheticEvent) {
    const cell = (event.target as Element).closest<HTMLElement>('[data-col]');
    const position = cell && positionOf(cell);
    if (!position) return null;
    return {
      position,
      target: focusTarget(cell) ?? cell,
      row: rowAt(position.row),
      column: prepared[position.col],
    };
  }
  /** Opens the menu of a row's cell or of a column header; no other cell has one. */
  function openMenu(
    { position, target, row, column }: NonNullable<ReturnType<typeof cellOf>>,
    anchor: MenuAnchor = target
  ) {
    if (row !== undefined) openCellMenu(row, column, target, anchor);
    else if (position.row === -1 && column && hasColumnMenu(column))
      openColumnMenu(column, target, anchor);
    else return false;
    return true;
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
    const cell = cellOf(event);
    if (!cell) return;
    const { position, target, row, column } = cell;
    // Focus inside a cell's own controls leaves keys to them, except Escape.
    if (target !== event.target) {
      if (event.key === 'Escape') {
        event.preventDefault();
        target.focus();
      }
      return;
    }
    if (isContextMenuKey(event) && openMenu(cell)) {
      event.preventDefault();
      return;
    }
    if (position.row === -1 && event.shiftKey && column) {
      const grow = rtl ? 'ArrowLeft' : 'ArrowRight';
      const shrink = rtl ? 'ArrowRight' : 'ArrowLeft';
      if (event.key === grow || event.key === shrink) {
        event.preventDefault();
        resize.adjust(
          column.id,
          event.key === grow ? RESIZE_STEP : -RESIZE_STEP
        );
        return;
      }
    }
    if (row !== undefined && (event.key === 'Enter' || event.key === 'F2')) {
      const primary =
        event.key === 'Enter'
          ? primaryAction(actionSections(itemActions?.(row) ?? []))
          : undefined;
      const inner = target.querySelector<HTMLElement>(focusableSelector);
      if (primary) runAction(primary, target);
      else if (inner) inner.focus();
      // The actions cell follows the last column.
      else if (!column) openMenu(cell);
      else return;
      event.preventDefault();
      return;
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
    const cell = cellOf(event);
    if (cell?.target === event.target) activate(cell.position);
  }

  function onCopy(event: ClipboardEvent<ComponentRef<'table'>>) {
    // A selection copies as usual; a focused cell copies its value.
    if (!window.getSelection()?.isCollapsed) return;
    const cell = cellOf(event);
    if (!cell?.column) return;
    const { position, row, column } = cell;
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
    const cell = cellOf(event);
    if (!cell || !openMenu(cell, { x: event.clientX, y: event.clientY }))
      return;
    event.preventDefault();
    activate(cell.position);
  }

  function onPointerOver(event: PointerEvent<ComponentRef<'table'>>) {
    if (!store) return;
    const { row, column } = cellOf(event) ?? {};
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
  const paged = !!pageSize && pageCount > 1 && !loading;

  return (
    <div
      ref={rootRef}
      className={classNames('altertable-table', className)}
      data-resized={resize.widths ? '' : undefined}
      data-paged={paged ? '' : undefined}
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
                  {...targetProps(
                    activeCell.row === -1 && activeCell.col === prepared.length
                  )}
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
              <TableTotalsRow
                position={footerRow}
                rowIndex={rowCount + 2}
                columns={prepared}
                activeCol={activeCell.row === footerRow ? activeCell.col : -1}
                hasActions={hasActions}
              />
            </tfoot>
          )}
        </table>
      </div>
      {paged && (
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
                <ControlIcon icon={PreviousPageIcon} size={16} />
              </Button>
            </Tooltip>
            <Tooltip content="Next page">
              <Button
                size="icon-compact"
                aria-label="Next page"
                disabled={page >= pageCount - 1}
                onClick={() => setPage(page + 1)}
              >
                <ControlIcon icon={NextPageIcon} size={16} />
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
/** The active cell, with its column and body row to follow them as either changes. */
type ActiveCell = CellPosition & { column?: string; key?: string };

const focusableSelector =
  'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([data-col])';

function positionOf(cell: Element): CellPosition | null {
  const row = cell.closest('[data-position]')?.getAttribute('data-position');
  const col = cell.getAttribute('data-col');
  if (row === null || row === undefined || col === null) return null;
  return { row: Number(row), col: Number(col) };
}

/** The element that takes focus for a cell: its header button, or the cell. */
function focusTarget(cell: HTMLElement) {
  return cell.hasAttribute('data-cell-target')
    ? cell
    : cell.querySelector<HTMLElement>('[data-cell-target]');
}

function cellTarget(table: ComponentRef<'table'>, { row, col }: CellPosition) {
  const cell = table.querySelector<HTMLElement>(
    `[data-position="${row}"] > [data-col="${col}"]`
  );
  return cell && focusTarget(cell);
}

/** What makes a cell a stop for the grid's roving focus. */
function targetProps(active: boolean) {
  return {
    'data-cell-target': '',
    'data-atbl-focus': 'inset',
    tabIndex: active ? 0 : -1,
  };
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
          <ControlIcon icon={HiddenColumnsIcon} size={12} />
        </button>
      </Tooltip>
    </span>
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
        <ControlIcon
          icon={
            direction === 'ascending' ? SortAscendingIcon : SortDescendingIcon
          }
          size={12}
        />
      )}
      <ControlIcon
        icon={DisclosureIcon}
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
      {...(menuable ? undefined : targetProps(active))}
    >
      {!menuable ? (
        column.header
      ) : column.description ? (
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
          ...targetProps(activeCol === col),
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
          {...targetProps(activeCol === columns.length)}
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

type TableTotalsRowProps<Row> = {
  position: number;
  rowIndex: number;
  columns: readonly PreparedColumn<Row>[];
  activeCol: number;
  hasActions: boolean;
};

/** Each column's sum or average, under a heading that names most of them. */
function TableTotalsRow<Row>({
  position,
  rowIndex,
  columns,
  activeCol,
  hasActions,
}: TableTotalsRowProps<Row>) {
  const sums = columns.some(column => column.total === 'sum');
  return (
    <tr
      aria-rowindex={rowIndex}
      data-position={position}
      className="altertable-table-totals"
    >
      {columns.map((column, col) =>
        col === 0 ? (
          <th
            key={column.id}
            scope="row"
            data-col={col}
            {...targetProps(activeCol === col)}
          >
            {sums ? 'Total' : 'Average'}
          </th>
        ) : (
          <td
            key={column.id}
            data-col={col}
            data-type={column.dataType}
            {...targetProps(activeCol === col)}
          >
            {column.total && (
              <>
                {/* Read aloud alone, a total names what it adds up. */}
                <span className="altertable-sr-only">
                  {column.total === 'sum' ? 'Total' : 'Average'} {column.label}
                  :{' '}
                </span>
                {sums && column.total === 'average' && (
                  <span
                    className="altertable-table-total-kind"
                    aria-hidden="true"
                  >
                    avg{' '}
                  </span>
                )}
                {column.totalText || <Missing />}
              </>
            )}
          </td>
        )
      )}
      {hasActions && (
        // oxlint-disable-next-line jsx-a11y/control-has-associated-label -- Rows have no total action; the empty cell keeps the grid rectangular.
        <td
          data-col={columns.length}
          {...targetProps(activeCol === columns.length)}
        />
      )}
    </tr>
  );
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
