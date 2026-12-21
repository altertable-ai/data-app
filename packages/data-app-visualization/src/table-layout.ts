/** What a table measures in the page: its width, scroll window, and columns. */
import {
  useEffect,
  useLayoutEffect,
  useState,
  type ComponentRef,
  type PointerEvent,
  type RefObject,
} from 'react';

/** Below this width, low-priority columns hide so the rest stay readable. */
const NARROW_TABLE_WIDTH = 600;

/** Whether the table's frame is narrower than `NARROW_TABLE_WIDTH`. The frame's
 * width comes from the page, not the columns, so hiding one cannot flip it back. */
export function useNarrow(root: RefObject<ComponentRef<'div'> | null>) {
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

/** Longer tables draw only the rows near the visible scroll window. */
const VIRTUALIZE_AFTER_ROWS = 200;
export const ESTIMATED_ROW_HEIGHT = 37;

/** The window moves by this many rows at a time, so most scroll frames draw none. */
const WINDOW_STEP = 10;

type RowWindow = { start: number; end: number; rowHeight: number };

function toStep(round: (value: number) => number, row: number) {
  return round(row / WINDOW_STEP) * WINDOW_STEP;
}

/** The rows within one viewport of the visible scroll window, measured before paint. */
export function useRowWindow(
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
        start: Math.max(0, toStep(Math.floor, top / rowHeight) - overscan),
        end: Math.min(
          count,
          toStep(Math.ceil, (top + viewport) / rowHeight) + overscan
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
export function useHeaderInset(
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
export function useHorizontalEdges(
  table: RefObject<ComponentRef<'table'> | null>
) {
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

/** Leaves room for content beside an outer cell's gutter. */
const MIN_COLUMN_WIDTH = 64;
/** Names the actions column among the column IDs. */
export const ACTIONS_COLUMN = '$actions';

/** Column widths that readers set. The first change freezes every column at its
 * drawn width, so one column grows or shrinks without the others moving. */
export function useColumnWidths(
  table: RefObject<ComponentRef<'table'> | null>,
  columns: readonly { id: string }[],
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

/** Focus scrolls a cell into the scrollport, where the sticky first column can
 * still cover it; this scrolls it out from under that column. */
export function revealPastStickyColumn(target: HTMLElement) {
  const sticky = target.closest('tr')?.firstElementChild;
  const scrollport = target.closest('table')?.parentElement;
  if (!sticky || !scrollport || sticky.contains(target)) return;
  const covering = sticky.getBoundingClientRect();
  const cell = target.getBoundingClientRect();
  const rtl = getComputedStyle(scrollport).direction === 'rtl';
  const overlap = rtl ? cell.right - covering.left : covering.right - cell.left;
  if (overlap > 0) scrollport.scrollLeft += rtl ? overlap : -overlap;
}
