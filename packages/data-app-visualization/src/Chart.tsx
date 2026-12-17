import {
  FloatingPortal,
  autoUpdate,
  flip,
  offset,
  shift,
  useFloating,
} from '@floating-ui/react';
import {
  memo,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentRef,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from 'react';

import {
  primaryAction,
  useMenu,
  withOrigin,
  type MenuAnchor,
  type MenuSections,
  runAction,
  isContextMenuKey,
  itemTriggerProps,
} from './action-menu.tsx';
import { observeAppearance } from './appearance-change.ts';
import { Button, PressButton } from './Button.tsx';
import type { HorizontalGridProps } from './chart-data.ts';
import {
  chartLinkStore,
  useChartLink,
  type ChartLink,
  type ChartLinkStore,
} from './chart-link.ts';
import {
  buildChartData,
  stackShown,
  calloutSamples,
  isSeriesShown,
  layoutChart,
  nearestSample,
  sampleLabel,
  type ChartCallout,
  type ChartData,
  type ChartLayout,
  type ChartMark,
  type ChartSeries,
  type ChartValueFormat,
  type ChartXValue,
  type SeriesData,
} from './chart-model.ts';
import { ChartRangeContext } from './chart-range.ts';
import {
  ChartTooltipContent,
  chartTable,
  describeReading,
  readingText,
  readSample,
  type ChartReading,
} from './chart-reading.tsx';
import { ChartLegend } from './ChartLegend.tsx';
import { classNames } from './classNames.ts';
import { useDataWarning } from './data-warnings.ts';
import { rowMenu, type ItemActions } from './ExplorationActionControl.tsx';
import { AppIcon } from './icons.ts';
import { copyEntries, useCopy } from './item-menu.tsx';
import { useOutsidePointerDown } from './outside-pointer.ts';
import { Placeholder, type DataStateProps } from './Placeholder.tsx';
import { RankedList } from './RankedList.tsx';
import type { RowField } from './row-field.ts';
import { TooltipSurface } from './TooltipSurface.tsx';

export type { ChartSeries, ChartValueFormat, ChartCallout, ChartXValue };

export type ChartProps<Row> = {
  /** Names the measures and scope for assistive technology. */
  ariaLabel: string;
  /** Rows to plot. Time charts sort them by time; category charts keep their order. */
  rows: readonly Row[];
  /** Each row's place on the horizontal axis: a `Date` or ISO date string draws
   * a time axis, any other string a category. Repeated or blank values are skipped. */
  x: RowField<Row, ChartXValue>;
  /** Labels x values on the axis, such as "Week 2" for offset 2, and categories
   * and numbers in readings. Times receive a `Date`; their readings keep the
   * full date and time. */
  xFormat?: (value: ChartXValue) => string;
  /** Keeps every x value a category, in row order, even dates and numbers:
   * for date-like labels whose spacing should not follow elapsed time. */
  categorical?: boolean;
  /** Measures to draw, in legend and palette order. */
  series: readonly [ChartSeries<Row>, ...ChartSeries<Row>[]];
  /** Formats values on the axis, tooltip, and callouts. */
  valueFormat?: ChartValueFormat;
  /** Names the period that series' `previous` values come from. */
  comparisonLabel?: string;
  /** Moves with other charts given the same link: hover, highlight, and zoom. */
  link?: ChartLink;
  /** Horizontal lines at meaningful values, such as a target. */
  references?: readonly ChartReference[];
  /** Actions for the row under the reader's pointer or keyboard focus. A sole
   * action, or the one marked `primary`, runs when the reader clicks the sample. */
  itemActions?: ItemActions<Row>;
  /** Draws the tooltip's content for the inspected sample; the chart places it.
   * Wrap `ChartTooltipContent` to add to the default. */
  tooltip?: (reading: ChartReading<Row>) => ReactNode;
  /** Draws controls over the plot's top end, such as Reset zoom. Render
   * `<ChartToolbarContent {...state} />` inside to extend the default; return
   * `null` to draw none, such as when the widget header resets the zoom. */
  toolbar?: (state: ChartToolbarState) => ReactNode;
  /** More entries for a row's menu, after its actions and before copying: icons,
   * links, submenus, and checkboxes. An entry may be `primary` too. */
  menu?: (row: Row) => MenuSections;
  /** The time window shown, to keep it in the URL or share it: `null` shows every
   * row. Without it, the chart zooms on its own, with its `link`. */
  zoom?: ChartRange | null;
  /** Called when the reader zooms in or resets, with the new window. */
  onZoomChange?: (range: ChartRange | null) => void;
  /** IDs of the series the legend hides, to keep them in the URL or state.
   * Without it, the chart keeps its own. Every series stays shown if all are given. */
  hiddenSeries?: readonly string[];
  /** Called when the reader shows or hides a series, with every hidden ID. */
  onHiddenSeriesChange?: (ids: string[]) => void;
  /** Plot height in pixels, without the legend. By default it follows the
   * chart's width, from 220px in a narrow card to 420px in a wide one. */
  height?: number;
  className?: string;
  /** Sets theme tokens for this chart, such as `--atbl-chart-1`. */
  style?: CSSProperties;
} & HorizontalGridProps &
  DataStateProps;

/** A window of time on a chart, from `start` to `end`. */
export type ChartRange = { start: Date; end: Date };

/** A labeled horizontal line, such as a goal or a limit. */
export type ChartReference = {
  value: number;
  label: string;
  axis?: 'start' | 'end';
};

type Inspection =
  | { kind: 'idle' }
  | { kind: 'pointer'; index: number; touch: boolean }
  | { kind: 'keyboard'; index: number }
  | { kind: 'selecting'; from: number; to: number };

const emptyHidden: ReadonlySet<string> = new Set();

/**
 * Lines, areas, and bars over time or categories, computed in one pass from
 * rows. Hover, touch, or arrow keys inspect a sample; the legend highlights
 * and hides series; dragging a time chart zooms in, and double-click or
 * Escape zooms out. Series with `previous` values compare periods.
 * @example
 * <Chart
 *   ariaLabel="Median page load, last 6 weeks"
 *   rows={rows}
 *   x={row => row.day}
 *   valueFormat={seconds => `${seconds.toFixed(2)}s`}
 *   series={[{ id: 'load', label: 'Load time', mark: 'area', value: row => row.p50, callouts: ['max', 'last'] }]}
 * />
 */
export function Chart<Row>({
  ariaLabel,
  rows,
  x,
  xFormat,
  categorical,
  series,
  valueFormat,
  comparisonLabel = 'Previous period',
  link: suppliedLink,
  references,
  itemActions,
  menu: menuEntries,
  tooltip,
  toolbar = state => <ChartToolbarContent {...state} />,
  zoom: suppliedZoom,
  onZoomChange,
  hiddenSeries,
  onHiddenSeriesChange,
  height: suppliedHeight,
  loading = false,
  empty,
  className,
  style,
  horizontalGrid = true,
}: ChartProps<Row>) {
  const ownLink = useChartLink();
  const store = chartLinkStore(suppliedLink ?? ownLink);
  const source = useId();
  const frameRef = useRef<ComponentRef<'div'>>(null);
  const size = useFrameSize(frameRef);
  const [ownHidden, setOwnHidden] = useState(emptyHidden);
  const hiddenIds = useMemo(
    () => (hiddenSeries ? new Set(hiddenSeries) : ownHidden),
    [hiddenSeries, ownHidden]
  );
  const [inspection, setInspection] = useState<Inspection>({ kind: 'idle' });

  const built = useMemo(
    () =>
      buildChartData({ rows, x, xFormat, categorical, series, valueFormat }),
    [rows, x, xFormat, categorical, series, valueFormat]
  );
  useDataWarning(
    ariaLabel,
    built.skipped
      ? `${built.skipped} rows with a blank or repeated x value were skipped.`
      : undefined,
    built.skipped
  );
  // Parts of a series, such as a funnel's drop-off, share their owner's entry.
  const legendSeries = useMemo(
    () => built.series.filter(item => item.owner === item.id),
    [built]
  );
  // Only current series stay hidden, and never all of them, however the series change.
  const hidden = useMemo(() => {
    const kept = legendSeries.filter(item => hiddenIds.has(item.id));
    return kept.length === 0 || kept.length === legendSeries.length
      ? emptyHidden
      : new Set(kept.map(item => item.id));
  }, [legendSeries, hiddenIds]);
  const data = useMemo(() => stackShown(built, hidden), [built, hidden]);
  const link = useLinkState(store);
  const zoomStart = suppliedZoom?.start.getTime();
  const zoomEnd = suppliedZoom?.end.getTime();
  const controlledZoom = useMemo(
    () =>
      zoomStart === undefined || zoomEnd === undefined
        ? null
        : ([zoomStart, zoomEnd] as const),
    [zoomStart, zoomEnd]
  );
  const zoom =
    data.scale !== 'time'
      ? null
      : suppliedZoom === undefined
        ? link.zoom
        : controlledZoom;
  const height = suppliedHeight ?? plotHeight(size?.width);
  const layout = useMemo(
    // Without rows, axes would only show made-up ticks.
    () =>
      size && !loading && data.keys.length > 0
        ? layoutChart(
            data,
            { width: size.width, height },
            { hidden, zoom, barRadius: size.barRadius },
            size.measure
          )
        : null,
    [data, size, height, hidden, zoom, loading]
  );

  // Rows that shrink while a sample is inspected end the inspection, so no
  // reading, tooltip or menu ever gets a row that is gone.
  const activeIndex =
    (inspection.kind === 'pointer' || inspection.kind === 'keyboard') &&
    inspection.index < data.rows.length
      ? inspection.index
      : undefined;
  const peerIndex =
    activeIndex === undefined && link.position?.source !== source
      ? peerSample(data, link.position?.key)
      : undefined;
  const shownIndex = activeIndex ?? peerIndex;

  // Stable, so the memoized sample controls skip renders while the pointer moves.
  const keys = data.keys;
  const inspect = useCallback(
    (next: Inspection) => {
      setInspection(next);
      const index =
        next.kind === 'pointer' || next.kind === 'keyboard'
          ? next.index
          : undefined;
      const key = index === undefined ? undefined : keys[index];
      store?.update({
        position: key === undefined ? null : { source, key },
      });
    },
    [keys, store, source]
  );
  const clear = useCallback(() => {
    setInspection({ kind: 'idle' });
    if (store?.read().position?.source === source)
      store.update({ position: null });
  }, [store, source]);
  const inspectSample = useCallback(
    (index: number) => inspect({ kind: 'keyboard', index }),
    [inspect]
  );
  // A tap outside the chart ends a touch reading, as it does for other tooltips.
  useOutsidePointerDown(
    inspection.kind === 'pointer' && inspection.touch,
    () => [frameRef.current],
    clear
  );

  // A scroll that moves the plot from under the pointer ends pointer inspection.
  const pointing = inspection.kind === 'pointer';
  const endPointing = useEffectEvent(() => inspect({ kind: 'idle' }));
  useEffect(() => {
    const frame = frameRef.current;
    if (!pointing || !frame) return;
    const start = frame.getBoundingClientRect();
    function onScroll() {
      const now = frame?.getBoundingClientRect();
      if (now && (now.top !== start.top || now.left !== start.left))
        endPointing();
    }
    const options = { capture: true, passive: true };
    window.addEventListener('scroll', onScroll, options);
    return () => window.removeEventListener('scroll', onScroll, options);
  }, [pointing]);
  // A chart that unmounts while inspected must not leave its mark in linked charts.
  useEffect(
    () => () => {
      if (store?.read().position?.source === source)
        store.update({ position: null });
    },
    [store, source]
  );
  const applyRange = use(ChartRangeContext);
  function zoomTo(range: readonly [number, number] | null) {
    store?.update({ zoom: range });
    onZoomChange?.(
      range && { start: new Date(range[0]), end: new Date(range[1]) }
    );
  }

  const activeLabel =
    activeIndex === undefined ? '' : sampleLabel(data, activeIndex);
  const activeReading =
    activeIndex === undefined ? '' : summarize(data, activeIndex, hidden);
  const rowActions = useMemo(
    () => rowMenu(itemActions, menuEntries),
    [itemActions, menuEntries]
  );
  const declared: MenuSections =
    rowActions && activeIndex !== undefined
      ? rowActions(data.rows[activeIndex] as Row)
      : [];
  const actionable = hasEntries(declared);
  const primary = primaryAction(declared);
  // Each sample gets a real button, named with its reading, so screen reader,
  // speech, and keyboard users reach every value and action directly.
  const controls = data.keys.length <= SAMPLE_CONTROL_LIMIT;
  const actionControls = controls && rowActions !== undefined;
  const surface = useRef<ComponentRef<'div'>>(null);
  const menu = useMenu();
  const openMenuRequest = menu.open;
  const menuOpen = menu.node !== null;
  const { copy, status: copyStatus } = useCopy();
  // Every sample has a menu: the row's actions, then copying its label and reading.
  const copySections = useCallback(
    (index: number): MenuSections =>
      copyEntries(copy, {
        label: sampleLabel(data, index),
        summary: readingText(
          ariaLabel,
          readSample(data, index, hidden, comparisonLabel)
        ),
        summaryDetail: 'Every series',
        table: () =>
          chartTable(
            data,
            hidden,
            comparisonLabel,
            layout?.start ?? 0,
            layout?.end ?? data.keys.length
          ),
      }),
    [copy, data, hidden, comparisonLabel, ariaLabel, layout?.start, layout?.end]
  );
  const openSampleMenu = useCallback(
    (index: number, origin: HTMLElement | null, anchor: MenuAnchor) => {
      inspect({ kind: 'keyboard', index });
      openMenuRequest({
        label: sampleLabel(data, index),
        origin,
        anchor,
        sections: [
          ...withOrigin(
            rowActions?.(data.rows[index] as Row) ?? [],
            origin ?? undefined
          ),
          ...copySections(index),
        ],
      });
    },
    [inspect, data, rowActions, copySections, openMenuRequest]
  );
  /** Opens the menu for the inspected sample, from the plot. */
  function openMenu(anchor?: MenuAnchor) {
    const plot = surface.current;
    if (activeIndex === undefined || !layout || !plot) return;
    const bounds = plot.getBoundingClientRect();
    openSampleMenu(
      activeIndex,
      plot,
      anchor ?? {
        x: bounds.left + (layout.x[activeIndex] ?? 0) - layout.plot.left,
        y: bounds.top + 8,
      }
    );
  }
  function runPrimaryAction() {
    if (primary) runAction(primary, surface.current ?? undefined);
    else if (actionable) openMenu();
  }

  const pointer = useRef<{ x: number; id: number; dragged: boolean } | null>(
    null
  );
  // A drag ends with a click on the control under the pointer; it must not run the control.
  const swallowClick = useRef(false);
  function localX(event: PointerEvent<ComponentRef<'div'>>) {
    return event.clientX - event.currentTarget.getBoundingClientRect().left;
  }
  function isControl(event: PointerEvent<ComponentRef<'div'>>) {
    return (
      event.target instanceof Element &&
      event.target.closest('.altertable-chart-toolbar') !== null
    );
  }
  function onPointerDown(event: PointerEvent<ComponentRef<'div'>>) {
    if (!layout || event.button !== 0 || isControl(event)) return;
    const at = localX(event);
    pointer.current = { x: at, id: event.pointerId, dragged: false };
    if (event.pointerType !== 'mouse') {
      const index = nearestSample(layout, at);
      // A tap toggles the sample it reads and switches between samples.
      if (index === undefined) return;
      // A tapped sample button also takes focus, which inspects it too.
      if (activeIndex === index) clear();
      else inspect({ kind: 'pointer', index, touch: true });
    }
  }
  function onPointerMove(event: PointerEvent<ComponentRef<'div'>>) {
    if (!layout || isControl(event)) return;
    const at = localX(event);
    const press = pointer.current;
    const canSelect =
      data.scale === 'time' && event.pointerType === 'mouse' && press;
    if (canSelect && (press.dragged || Math.abs(at - press.x) > 4)) {
      press.dragged = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      setInspection({ kind: 'selecting', from: press.x, to: at });
      return;
    }
    // The sample a menu is open for stays inspected until the menu closes.
    if (menuOpen) return;
    const index = nearestSample(layout, at);
    if (index === undefined) return;
    if (inspection.kind !== 'pointer' || inspection.index !== index)
      inspect({
        kind: 'pointer',
        index,
        touch: event.pointerType !== 'mouse',
      });
  }
  function onPointerUp(event: PointerEvent<ComponentRef<'div'>>) {
    const press = pointer.current;
    pointer.current = null;
    if (!layout || !press) return;
    if (inspection.kind === 'selecting' && layout.xToTime) {
      const left = Math.min(inspection.from, inspection.to);
      const right = Math.max(inspection.from, inspection.to);
      const start = layout.xToTime(Math.max(left, layout.plot.left));
      const end = layout.xToTime(Math.min(right, layout.plot.right));
      clear();
      swallowClick.current = true;
      if (right - left < 8 || end - start < data.interval) return;
      // Inside a widget with a date filter, the range filters the period.
      if (!applyRange?.({ start: new Date(start), end: new Date(end) }))
        zoomTo([start, end]);
      return;
    }
    if (event.pointerType === 'mouse' && !press.dragged && !controls)
      runPrimaryAction();
  }

  function onKeyDown(event: KeyboardEvent<ComponentRef<'div'>>) {
    if (!layout) return;
    const target = sampleStep(
      event.key,
      activeIndex ?? layout.end,
      layout.start,
      layout.end
    );
    if (target !== undefined) {
      event.preventDefault();
      inspect({ kind: 'keyboard', index: target });
      return;
    }
    if (event.key === 'Escape') {
      if (inspection.kind !== 'idle') clear();
      else if (zoom) zoomTo(null);
      else return;
      event.preventDefault();
    } else if ((event.key === 'Enter' || event.key === ' ') && actionable) {
      event.preventDefault();
      runPrimaryAction();
    } else if (isContextMenuKey(event)) {
      event.preventDefault();
      openMenu();
    }
  }

  const hasComparison = data.series.some(item => item.previous);
  const comparisonOnBars = layout?.comparison === 'pairs';
  // The key's bar takes the color of the bars it stands for.
  const comparedColor =
    data.series.find(item => item.previous)?.color ?? 'var(--atbl-muted)';
  // One bar series whose category names no longer fit reads as rows instead.
  const rowSeries = useMemo(
    () => layout && barRowSeries(data, layout),
    [data, layout]
  );
  // An empty chart has nothing to toggle; a loading one keeps its key in place.
  const showLegend =
    !rowSeries &&
    (legendSeries.length > 1 || hasComparison) &&
    (loading || data.keys.length > 0);
  function toggle(id: string) {
    const next = new Set(hidden);
    if (next.has(id)) next.delete(id);
    else if (next.size < legendSeries.length - 1) next.add(id);
    setOwnHidden(next);
    onHiddenSeriesChange?.([...next]);
  }
  const highlighted = link.series;

  // Announces keyboard steps on the plot. Pointer moves stay silent, and sample
  // buttons already name themselves when focused.
  const readout =
    activeIndex !== undefined &&
    inspection.kind === 'keyboard' &&
    !actionControls
      ? `${activeLabel}: ${activeReading}`
      : '';
  const toolbarContent = toolbar({
    zoom: zoom && { start: new Date(zoom[0]), end: new Date(zoom[1]) },
    resetZoom: () => zoomTo(null),
  });

  return (
    <figure
      className={classNames('altertable-chart', className)}
      style={style}
      aria-label={ariaLabel}
      aria-busy={loading || undefined}
    >
      {/* The toolbar shares the legend's row, so it never covers the plot. */}
      <div className="altertable-chart-header">
        {showLegend && (
          <ul
            className="altertable-chart-key"
            aria-label={`${ariaLabel} series`}
          >
            {legendSeries.map(item => (
              <li
                key={item.id}
                data-inactive={hidden.has(item.id) || undefined}
                onPointerEnter={() => store?.update({ series: item.id })}
                onPointerLeave={() => store?.update({ series: null })}
              >
                <button
                  type="button"
                  className="altertable-chart-key-toggle"
                  data-atbl-focus="ring"
                  data-atbl-control="default"
                  aria-pressed={!hidden.has(item.id)}
                  onFocus={() => store?.update({ series: item.id })}
                  onBlur={() => store?.update({ series: null })}
                  onClick={() => toggle(item.id)}
                >
                  <ChartLegend.Marker kind={item.mark} color={item.color} />
                  <span
                    className="altertable-chart-key-label"
                    title={item.label}
                  >
                    {item.label}
                  </span>
                </button>
              </li>
            ))}
            {hasComparison && (
              <li>
                <svg
                  aria-hidden="true"
                  focusable="false"
                  viewBox="0 0 20 12"
                  className="altertable-chart-legend-marker"
                >
                  {/* Drawn as the plot draws it: a paler bar beside bars, dashes
                  beside lines. */}
                  {comparisonOnBars ? (
                    <rect
                      x="6"
                      y="2"
                      width="8"
                      height="10"
                      rx="1.5"
                      fill={`color-mix(in oklab, ${comparedColor} 50%, var(--atbl-surface))`}
                    />
                  ) : (
                    <path
                      d="M1 6H19"
                      stroke="var(--atbl-muted)"
                      strokeWidth="2"
                      strokeDasharray="3 3"
                      strokeLinecap="round"
                    />
                  )}
                </svg>
                <span className="altertable-chart-key-label">
                  {comparisonLabel}
                </span>
              </li>
            )}
          </ul>
        )}
        <div className="altertable-chart-toolbar">{toolbarContent}</div>
      </div>
      {/* oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- Pointer inspection of the whole plot; every value is also a button or reachable by keyboard. */}
      <div
        ref={frameRef}
        className="altertable-chart-frame"
        style={rowSeries ? undefined : { height }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          pointer.current = null;
          clear();
        }}
        onPointerLeave={event => {
          if (event.pointerType === 'mouse' && !pointer.current) clear();
        }}
        onClickCapture={event => {
          if (!swallowClick.current) return;
          swallowClick.current = false;
          event.preventDefault();
          event.stopPropagation();
        }}
        onDoubleClick={() => zoom && zoomTo(null)}
      >
        {rowSeries ? (
          <ChartRows
            ariaLabel={ariaLabel}
            data={data}
            series={rowSeries}
            actions={rowActions}
          />
        ) : (
          layout &&
          size && (
            <>
              <svg
                className="altertable-chart-svg"
                width={size.width}
                height={height}
                aria-hidden="true"
                focusable="false"
              >
                <ChartPlot
                  layout={layout}
                  grid={horizontalGrid}
                  labelControls={actionControls && hasLabelRoom(layout)}
                  references={references}
                  measure={size.measure}
                  highlighted={highlighted}
                />
                <ChartActiveLayer
                  layout={layout}
                  index={shownIndex}
                  peer={activeIndex === undefined}
                  peerTime={
                    activeIndex === undefined &&
                    typeof link.position?.key === 'number' &&
                    link.position.source !== source
                      ? link.position.key
                      : undefined
                  }
                  band={data.series.some(
                    item => item.mark === 'bar' && isSeriesShown(item, hidden)
                  )}
                  inspection={inspection}
                />
              </svg>
              {!actionControls && (
                // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- An application role owns its arrow keys; the linter does not count it as interactive.
                <div
                  ref={surface}
                  role="application"
                  // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- As above.
                  tabIndex={0}
                  aria-label={`Inspect ${ariaLabel}`}
                  aria-roledescription="chart"
                  aria-describedby={readout ? `${source}-readout` : undefined}
                  data-atbl-focus="inset"
                  className="altertable-chart-surface"
                  data-actionable={actionable || undefined}
                  style={{
                    left: layout.plot.left,
                    top: layout.plot.top,
                    width: layout.plot.right - layout.plot.left,
                    height: layout.plot.bottom - layout.plot.top,
                  }}
                  onContextMenu={event => {
                    event.preventDefault();
                    openMenu({ x: event.clientX, y: event.clientY });
                  }}
                  onKeyDown={onKeyDown}
                  onFocus={event => {
                    if (
                      event.target === event.currentTarget &&
                      inspection.kind === 'idle' &&
                      !event.currentTarget.matches(':hover') &&
                      layout.end > layout.start
                    )
                      inspect({ kind: 'keyboard', index: layout.end - 1 });
                  }}
                  onBlur={() => {
                    // Opening a menu keeps the sample it is for.
                    if (!menu.isOpen()) clear();
                  }}
                />
              )}
              {/* The menu names its sample, so the tooltip makes way for it. */}
              {activeIndex !== undefined && !menuOpen && (
                <ChartTooltip
                  frame={frameRef}
                  layout={layout}
                  data={data}
                  index={activeIndex}
                  hidden={hidden}
                  comparisonLabel={comparisonLabel}
                  touch={inspection.kind === 'pointer' && inspection.touch}
                  content={tooltip}
                  hint={
                    actionable
                      ? (primary?.label ?? 'Click for actions')
                      : undefined
                  }
                />
              )}
            </>
          )
        )}
        {(loading || data.keys.length === 0) && (
          <Placeholder
            loading={loading}
            empty={empty}
            shape={<PlotShape mark={placeholderMark(series)} />}
          />
        )}
        {controls && !rowSeries && (
          <ChartSamples
            data={data}
            layout={layout}
            hidden={hidden}
            actions={rowActions}
            openMenu={openSampleMenu}
            menuOpening={menu.isOpen}
            onInspect={inspectSample}
            onLeave={clear}
          />
        )}
        {menu.node}
      </div>
      <span
        id={`${source}-readout`}
        className="altertable-visually-hidden"
        aria-live="polite"
      >
        {readout}
      </span>
      {copyStatus}
    </figure>
  );
}

/** The mark a placeholder draws: bars if any series has them, then areas, then lines. */
function placeholderMark<Row>(series: readonly ChartSeries<Row>[]): ChartMark {
  const marks = series.map(item => item.mark ?? 'line');
  return marks.includes('bar')
    ? 'bar'
    : marks.includes('area')
      ? 'area'
      : 'line';
}

// A gentle rise, in a 100 by 100 box, for lines and areas.
const placeholderCurve =
  'M0 55C2 54.2 8 52 12 50C16 48 20 42.8 24 43C28 43.2 32 48.7 36 51C40 53.3 44 58.8 48 57C52 55.2 56 44.2 60 40C64 35.8 68 33.8 72 32C76 30.2 80 29.5 84 29C88 28.5 93.3 28.3 96 29C98.7 29.7 99.3 32.3 100 33';

// Heights that read as a chart without suggesting a trend.
const placeholderBars = [46, 62, 54, 72, 58, 80, 66, 52, 70, 60, 76, 64];

type PlotShapeProps = { mark: ChartMark };

/** A plot's gridlines and marks, without values. */
function PlotShape({ mark }: PlotShapeProps) {
  return (
    <div className="altertable-chart-placeholder" data-mark={mark}>
      {mark === 'bar' ? (
        placeholderBars.map((height, index) => (
          <span
            key={index}
            className="altertable-placeholder-shape"
            style={{ height: `${height}%` }}
          />
        ))
      ) : (
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <path
            className="altertable-placeholder-shape"
            d={
              mark === 'area' ? `${placeholderCurve}V100H0Z` : placeholderCurve
            }
          />
        </svg>
      )}
    </div>
  );
}

/** Longer series stay reachable by keyboard inspection instead of thousands of buttons. */
const SAMPLE_CONTROL_LIMIT = 400;

function hasEntries(sections: MenuSections) {
  return sections.some(section =>
    'kind' in section ? section.items.length > 0 : section.length > 0
  );
}

/** The sample a key moves inspection to, within the samples in view. */
function sampleStep(key: string, current: number, start: number, end: number) {
  if (end <= start) return undefined;
  const page = Math.max(1, Math.round((end - start) / 10));
  const moves: Record<string, number> = {
    ArrowRight: current + 1,
    ArrowLeft: current - 1,
    PageUp: current - page,
    PageDown: current + page,
    Home: start,
    End: end - 1,
  };
  const target = moves[key];
  return target === undefined
    ? undefined
    : Math.min(end - 1, Math.max(start, target));
}

/** The bar series a category chart draws as rows: its only series, of
 * non-negative bars whose names would be thinned out or shortened. Rows give
 * each name its own line. A chart with more series keeps its columns and its
 * key, so a hidden series can be shown again. */
function barRowSeries<Row>(data: ChartData<Row>, layout: ChartLayout) {
  if (data.scale !== 'category') return null;
  const [only, ...others] = data.series;
  if (!only || others.length > 0 || only.mark !== 'bar') return null;
  // Rows grow from zero; a negative bar keeps its columns around the baseline.
  if (only.values.some(value => value < 0)) return null;
  const thinned = layout.xTicks.length < layout.end - layout.start;
  const shortened = layout.xTicks.some(tick => tick.label.endsWith('…'));
  return thinned || shortened ? only : null;
}

type ChartRowsProps<Row> = {
  ariaLabel: string;
  data: ChartData<Row>;
  series: SeriesData;
  actions: ((row: Row) => MenuSections) | undefined;
};

type ChartRow<Row> = { row: Row; index: number };

/** A narrow category bar chart, as a ranked list in the data's own order. */
function ChartRows<Row>({
  ariaLabel,
  data,
  series,
  actions,
}: ChartRowsProps<Row>) {
  const rows = useMemo(
    () => data.rows.map((row, index) => ({ row, index })),
    [data.rows]
  );
  const { previous } = series;
  return (
    <RankedList<ChartRow<Row>>
      ariaLabel={ariaLabel}
      rows={rows}
      id={item => String(data.keys[item.index])}
      label={item => sampleLabel(data, item.index)}
      value={item => series.values[item.index] ?? 0}
      previous={previous ? item => previous[item.index] : undefined}
      valueFormat={series.short}
      // RankedList ends each row's menu with copying, as samples' menus do.
      menu={actions && (item => actions(item.row))}
      tone={series.color}
    />
  );
}

/** Category labels become action menus where each sample has room for one. */
function hasLabelRoom(layout: ChartLayout) {
  return sampleWidth(layout) >= 28;
}

function sampleWidth(layout: ChartLayout) {
  const { x, start, end, band } = layout;
  if (band > 0) return band;
  const span = (x[end - 1] ?? 0) - (x[start] ?? 0);
  return end - start > 1
    ? span / (end - start - 1)
    : layout.plot.right - layout.plot.left;
}

type ChartSamplesProps<Row> = {
  data: ChartData<Row>;
  layout: ChartLayout | null;
  hidden: ReadonlySet<string>;
  actions: ((row: Row) => MenuSections) | undefined;
  /** Opens the chart's menu for a sample. */
  openMenu: (
    index: number,
    origin: HTMLElement | null,
    anchor: MenuAnchor
  ) => void;
  /** Whether focus leaving now goes to the menu being opened. */
  menuOpening: () => boolean;
  onInspect: (index: number) => void;
  onLeave: () => void;
};

/** One button per sample, over its column, named with its reading and action.
 * Samples with actions are tab stops; the rest are read and spoken but skipped by Tab. */
const ChartSamples = memo(function ChartSamples<Row>({
  data,
  layout,
  hidden,
  actions: rowActions,
  openMenu,
  menuOpening,
  onInspect,
  onLeave,
}: ChartSamplesProps<Row>) {
  const columns = useRef(new Map<number, ComponentRef<'button'>>());
  const start = layout?.start ?? 0;
  const end = layout?.end ?? data.keys.length;
  const width = layout ? sampleWidth(layout) : 0;
  const labels = layout !== null && hasLabelRoom(layout);
  function move(event: KeyboardEvent<ComponentRef<'button'>>, index: number) {
    const target = sampleStep(event.key, index, start, end);
    if (target === undefined) return;
    event.preventDefault();
    columns.current.get(target)?.focus();
  }
  const samples: ReactNode[] = [];
  for (let index = start; index < end; index++) {
    const row = data.rows[index] as Row;
    const label = sampleLabel(data, index);
    const reading = summarize(data, index, hidden);
    const sections = rowActions?.(row) ?? [];
    const actionable = hasEntries(sections);
    const primary = primaryAction(sections);
    const sampleIndex = index;
    const x = layout?.x[index] ?? 0;
    // Edge samples keep their half-step inside the plot, so the page never scrolls sideways.
    const left = layout ? Math.max(layout.plot.left, x - width / 2) : 0;
    const right = layout ? Math.min(layout.plot.right, x + width / 2) : 0;
    const name = primary
      ? `${label}: ${reading}. ${primary.label}`
      : actionable
        ? `${label}: ${reading}. Actions`
        : `${label}: ${reading}`;
    const trigger = itemTriggerProps({
      primary,
      pressOpens: actionable,
      open: (origin, anchor) =>
        openMenu(
          sampleIndex,
          origin instanceof HTMLElement ? origin : null,
          anchor
        ),
    });
    samples.push(
      <div key={data.keys[index]} className="altertable-chart-sample">
        <button
          type="button"
          // The chart marks focus itself, with the band or crosshair and the tooltip.
          data-atbl-focus="marker"
          ref={element => {
            if (element) columns.current.set(sampleIndex, element);
            else columns.current.delete(sampleIndex);
          }}
          className="altertable-chart-sample-column"
          tabIndex={actionable ? 0 : -1}
          aria-label={name}
          {...trigger}
          style={
            layout
              ? {
                  left,
                  top: layout.plot.top,
                  width: right - left,
                  height: layout.plot.bottom - layout.plot.top,
                }
              : undefined
          }
          onFocus={() => onInspect(sampleIndex)}
          onBlur={() => {
            if (!menuOpening()) onLeave();
          }}
          onKeyDown={event => {
            move(event, sampleIndex);
            trigger.onKeyDown(event);
          }}
        />
        {labels && actionable && (
          // Where samples have room, their axis labels open their menus.
          <PressButton
            className="altertable-chart-sample-label"
            variant="ghost"
            size="compact"
            aria-haspopup="menu"
            aria-label={`${label}: Actions`}
            style={{
              left: x,
              top: layout.plot.bottom + 4,
              maxWidth: right - left,
            }}
            onPress={event =>
              openMenu(
                sampleIndex,
                event.target instanceof HTMLElement ? event.target : null,
                event.target
              )
            }
          >
            <span title={label}>{label}</span>
            {/* Narrow samples give the chevron's room to the name. */}
            {right - left >= 56 && <AppIcon name="disclosure" size={12} />}
          </PressButton>
        )}
      </div>
    );
  }
  return <div className="altertable-chart-samples">{samples}</div>;
}) as <Row>(props: ChartSamplesProps<Row>) => ReactNode;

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

type FrameSize = {
  width: number;
  measure: (text: string) => number;
  /** The bar radius the theme sets, in pixels. */
  barRadius: number;
};

/** A plot's default height for its width: the same rule as
 * `--atbl-internal-plot-height`, so charts and placeholders in a row line up. */
function plotHeight(width: number | undefined) {
  return width === undefined
    ? 220
    : Math.round(Math.min(420, Math.max(220, width * 0.28)));
}

/** The frame's width, a text measure in its axis font, and the theme lengths the
 * chart draws with, kept current on resize and on theme changes. */
function useFrameSize(
  frame: RefObject<ComponentRef<'div'> | null>
): FrameSize | null {
  const [size, setSize] = useState<FrameSize | null>(null);
  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    const target = element;
    // Text widths in the axis font, measured again when fonts or the theme change.
    function createMeasure() {
      const style = getComputedStyle(target);
      const font = `${style.getPropertyValue('--atbl-chart-axis-font-size') || '12px'} ${style.fontFamily}`;
      const context = document.createElement('canvas').getContext('2d');
      const widths = new Map<string, number>();
      return (text: string) => {
        let width = widths.get(text);
        if (width === undefined) {
          if (context) {
            context.font = font;
            width = context.measureText(text).width;
          } else width = text.length * 7;
          widths.set(text, width);
        }
        return width;
      };
    }
    let measure = createMeasure();
    function update() {
      const width = Math.floor(target.getBoundingClientRect().width);
      const barRadius =
        parseFloat(
          getComputedStyle(target).getPropertyValue(
            '--atbl-internal-chart-bar-radius'
          )
        ) || 0;
      setSize(current =>
        current?.width === width &&
        current.barRadius === barRadius &&
        current.measure === measure
          ? current
          : { width, measure, barRadius }
      );
    }
    update();
    const observer = new ResizeObserver(update);
    observer.observe(target);
    const stopObserving = observeAppearance(() => {
      measure = createMeasure();
      update();
    });
    return () => {
      observer.disconnect();
      stopObserving();
    };
  }, [frame]);
  return size;
}

/** The sample a linked chart points at: the same category, or the nearest time within one interval. */
function peerSample<Row>(
  data: ChartData<Row>,
  key: number | string | undefined
): number | undefined {
  if (key === undefined) return undefined;
  if (data.scale === 'category') {
    const index = data.keys.indexOf(key);
    return index < 0 ? undefined : index;
  }
  if (typeof key !== 'number') return undefined;
  let best: number | undefined;
  let distance = Infinity;
  let low = 0;
  let high = data.keys.length - 1;
  while (low <= high) {
    const middle = (low + high) >>> 1;
    const candidate = data.keys[middle] as number;
    const gap = Math.abs(candidate - key);
    if (gap < distance) {
      distance = gap;
      best = middle;
    }
    if (candidate < key) low = middle + 1;
    else high = middle - 1;
  }
  return distance <= data.interval / 2 ? best : undefined;
}

function summarize<Row>(
  data: ChartData<Row>,
  index: number,
  hidden: ReadonlySet<string>
) {
  return describeReading(readSample(data, index, hidden, ''));
}

/** Lines whose data starts or ends inside the plot, as over bars, fade in and out
 * there instead of stopping abruptly. A zoomed line that continues past the plot's
 * edge runs on, clipped. Gradient stops as [offset, opacity], or null when no end
 * fades. */
function lineFade(layout: ChartLayout): [number, number][] | null {
  const { plot, x, start, end } = layout;
  const width = plot.right - plot.left;
  const first = x[start];
  const last = x[end - 1];
  if (first === undefined || last === undefined || width <= 0) return null;
  // A sample beyond the window carries the line to the edge on that side.
  const fadesIn = start === 0 && first - plot.left >= 4;
  const fadesOut = end === x.length && plot.right - last >= 4;
  if (!fadesIn && !fadesOut) return null;
  const inset = Math.max(
    fadesIn ? first - plot.left : 0,
    fadesOut ? plot.right - last : 0
  );
  if (last - first < 4 * inset) return null;
  function at(position: number) {
    return (position - plot.left) / width;
  }
  const length = Math.min(inset, 48);
  const stops: [number, number][] = fadesIn
    ? [
        [at(first), 0.1],
        [at(first + length), 1],
      ]
    : [[0, 1]];
  if (fadesOut) stops.push([at(last - length), 1], [at(last), 0.1]);
  else stops.push([1, 1]);
  return stops;
}

const plotLayers = [
  'previousBars',
  'bars',
  'partialBars',
  'area',
  'previous',
  'partialLine',
  'line',
] as const;

const layerClass: Record<(typeof plotLayers)[number], string> = {
  previousBars: 'previous-bars',
  bars: 'bars',
  partialBars: 'partial-bars',
  area: 'area',
  previous: 'previous',
  partialLine: 'partial-line',
  line: 'line',
};

/** Partial bars and hatched series fill with stripes instead of solid color. */
function isStriped(layer: (typeof plotLayers)[number], series: SeriesData) {
  return (
    layer === 'partialBars' ||
    (series.hatched && (layer === 'bars' || layer === 'area'))
  );
}

type ChartPlotProps = {
  layout: ChartLayout;
  grid: boolean;
  /** Sample label menus replace the axis labels. */
  labelControls: boolean;
  references: readonly ChartReference[] | undefined;
  measure: (text: string) => number;
  highlighted: string | null;
};

const referenceHeight = 18;
const referencePadding = 6;
const referenceInset = 8;

/** Everything that changes with data, size, or view; inspection never re-renders it. */
const ChartPlot = memo(function ChartPlot({
  layout,
  grid,
  labelControls,
  references,
  measure,
  highlighted,
}: ChartPlotProps) {
  const { plot, axes, xTicks, shapes } = layout;
  const clipId = useId();
  const startAxis = axes.find(axis => axis.side === 'start');
  const endAxis = axes.find(axis => axis.side === 'end');
  const gridAxis = startAxis ?? endAxis;
  const highlightKnown =
    highlighted !== null &&
    shapes.some(shape => shape.series.owner === highlighted);
  const fade = lineFade(layout);
  return (
    <>
      <defs>
        {fade && (
          <>
            <linearGradient
              id={`${clipId}-fade-gradient`}
              gradientUnits="userSpaceOnUse"
              x1={plot.left}
              x2={plot.right}
            >
              {fade.map(([offset, opacity]) => (
                <stop
                  key={offset}
                  offset={offset}
                  stopColor="white"
                  stopOpacity={opacity}
                />
              ))}
            </linearGradient>
            <mask
              id={`${clipId}-fade`}
              maskUnits="userSpaceOnUse"
              x={plot.left}
              y={plot.top - 4}
              width={plot.right - plot.left}
              height={plot.bottom - plot.top + 8}
            >
              <rect
                x={plot.left}
                y={plot.top - 4}
                width={plot.right - plot.left}
                height={plot.bottom - plot.top + 8}
                fill={`url(#${clipId}-fade-gradient)`}
              />
            </mask>
          </>
        )}
        <clipPath id={`${clipId}-plot`}>
          <rect
            x={plot.left}
            y={plot.top - 4}
            width={plot.right - plot.left}
            height={plot.bottom - plot.top + 8}
          />
        </clipPath>
        {shapes.map(
          ({ series }, index) =>
            series.mark === 'area' && (
              <linearGradient
                key={series.id}
                id={`${clipId}-fill-${index}`}
                gradientUnits="userSpaceOnUse"
                x1="0"
                x2="0"
                y1={plot.top}
                y2={plot.bottom}
              >
                <stop
                  offset="0"
                  stopColor={series.color}
                  stopOpacity={series.stack ? 0.55 : 0.28}
                />
                <stop
                  offset="1"
                  stopColor={series.color}
                  stopOpacity={series.stack ? 0.35 : 0.02}
                />
              </linearGradient>
            )
        )}
        {shapes.map(
          ({ series }, index) =>
            (series.hatched || series.partial) && (
              <pattern
                key={series.id}
                id={`${clipId}-stripes-${index}`}
                patternUnits="userSpaceOnUse"
                width="6"
                height="6"
                patternTransform="rotate(45)"
              >
                <rect width="6" height="6" fill={series.color} opacity={0.16} />
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="6"
                  stroke={series.color}
                  strokeWidth="2.5"
                  opacity={0.55}
                />
              </pattern>
            )
        )}
      </defs>
      <g className="altertable-chart-grid">
        {gridAxis?.ticks.map(
          tick =>
            (grid || tick === 0) && (
              <line
                key={tick}
                x1={plot.left}
                x2={plot.right}
                y1={gridAxis.toY(tick)}
                y2={gridAxis.toY(tick)}
                data-zero={tick === 0 || undefined}
              />
            )
        )}
      </g>
      {startAxis && (
        <g className="altertable-chart-axis" data-side="start">
          {startAxis.ticks.map((tick, index) => (
            <text
              key={tick}
              x={plot.left - 10}
              y={startAxis.toY(tick)}
              textAnchor="end"
              dominantBaseline="central"
            >
              {startAxis.labels[index]}
            </text>
          ))}
        </g>
      )}
      {endAxis && (
        <g className="altertable-chart-axis" data-side="end">
          {endAxis.ticks.map((tick, index) => (
            <text
              key={tick}
              x={plot.right + 10}
              y={endAxis.toY(tick)}
              textAnchor="start"
              dominantBaseline="central"
            >
              {endAxis.labels[index]}
            </text>
          ))}
        </g>
      )}
      <g className="altertable-chart-axis" data-side="bottom">
        {(labelControls ? [] : xTicks).map(tick => (
          <g key={`${tick.x}:${tick.label}`}>
            <line
              x1={tick.x}
              x2={tick.x}
              y1={plot.bottom}
              y2={plot.bottom + 5}
            />
            <text x={tick.labelX} y={plot.bottom + 19} textAnchor="middle">
              {tick.label}
            </text>
          </g>
        ))}
      </g>
      <g clipPath={`url(#${clipId}-plot)`}>
        {/* Bars sit behind fills, and lines on top, whatever the series order. */}
        {plotLayers.map(layer =>
          shapes.map((shape, index) => {
            const d = shape[layer];
            if (!d) return null;
            const { series } = shape;
            return (
              <path
                key={`${layer}:${series.id}`}
                className={`altertable-chart-${layerClass[layer]}`}
                data-mark={series.mark}
                data-dimmed={
                  highlightKnown && highlighted !== series.owner
                    ? true
                    : undefined
                }
                d={d}
                mask={
                  // Only lines and areas fade; bars and their pairs stand whole.
                  fade && series.mark !== 'bar'
                    ? `url(#${clipId}-fade)`
                    : undefined
                }
                style={{
                  color: series.color,
                  // Inline, so the pattern or gradient wins over the mark's CSS fill.
                  fill: isStriped(layer, series)
                    ? `url(#${clipId}-stripes-${index})`
                    : layer === 'area'
                      ? `url(#${clipId}-fill-${index})`
                      : undefined,
                }}
              />
            );
          })
        )}
      </g>
      {references?.map(reference => {
        const axis =
          (reference.axis === 'end' ? endAxis : startAxis) ?? gridAxis;
        if (!axis) return null;
        const y = axis.toY(reference.value);
        if (y < plot.top || y > plot.bottom) return null;
        // The label sits on its line in a chip of the surface, so marks under it
        // and the axis labels beside the plot never run into it.
        const width = measure(reference.label) + 2 * referencePadding;
        const chipY = Math.min(
          Math.max(y, plot.top + referenceHeight / 2),
          plot.bottom - referenceHeight / 2
        );
        const chipX = plot.right - referenceInset - width;
        return (
          <g
            key={`${reference.label}:${reference.value}`}
            className="altertable-chart-reference"
          >
            <line x1={plot.left} x2={plot.right} y1={y} y2={y} />
            {reference.label && (
              <>
                <rect
                  x={chipX}
                  y={chipY - referenceHeight / 2}
                  width={width}
                  height={referenceHeight}
                  rx={referenceHeight / 2}
                />
                <text
                  x={chipX + width / 2}
                  y={chipY}
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {reference.label}
                </text>
              </>
            )}
          </g>
        );
      })}
      <ChartCallouts
        layout={layout}
        highlighted={highlightKnown ? highlighted : null}
      />
    </>
  );
});

type ChartCalloutsProps = {
  layout: ChartLayout;
  highlighted: string | null;
};

/** Value labels at the lowest, highest, or latest sample, placed clear of the line. */
function ChartCallouts({ layout, highlighted }: ChartCalloutsProps) {
  const { plot, x, start, end } = layout;
  const labels: ReactNode[] = [];
  for (const shape of layout.shapes) {
    const { series, y } = shape;
    if (!series.callouts.length || (!shape.line && !shape.bars)) continue;
    const found = calloutSamples(series.top, start, end);
    const placed = new Set<number>();
    // The latest value wins where callouts coincide, since it reads in the series color.
    for (const kind of ['last', 'max', 'min'] as const) {
      const index = found[kind];
      if (
        index === undefined ||
        !series.callouts.includes(kind) ||
        placed.has(index)
      )
        continue;
      placed.add(index);
      const px = x[index] ?? 0;
      const py = y[index] ?? 0;
      const neighbor = y[index - 1] ?? y[index + 1] ?? py;
      const below =
        kind === 'min' ||
        (kind === 'last' && neighbor < py - 1 && py < plot.bottom - 28) ||
        py < plot.top + 22;
      const anchor =
        px > plot.right - 36 ? 'end' : px < plot.left + 36 ? 'start' : 'middle';
      labels.push(
        <g
          key={`${series.id}:${kind}`}
          className="altertable-chart-callout"
          data-kind={kind}
          data-dimmed={
            highlighted !== null && highlighted !== series.owner
              ? true
              : undefined
          }
          style={{ color: series.color }}
        >
          <circle cx={px} cy={py} r={4} />
          <text
            x={px + (anchor === 'end' ? 4 : anchor === 'start' ? -4 : 0)}
            y={below ? py + 22 : py - 12}
            textAnchor={anchor}
            dominantBaseline={below ? 'hanging' : 'auto'}
          >
            {series.short(series.values[index] ?? 0)}
          </text>
        </g>
      );
    }
  }
  return <g>{labels}</g>;
}

type ChartActiveLayerProps = {
  layout: ChartLayout;
  index: number | undefined;
  /** Another linked chart points here: mark the place without a tooltip. */
  peer: boolean;
  /** A linked chart's time, when it falls between this chart's samples. */
  peerTime: number | undefined;
  band: boolean;
  inspection: Inspection;
};

function ChartActiveLayer({
  layout,
  index,
  peer,
  peerTime,
  band,
  inspection,
}: ChartActiveLayerProps) {
  const { plot } = layout;
  if (inspection.kind === 'selecting') {
    const left = Math.max(plot.left, Math.min(inspection.from, inspection.to));
    const right = Math.min(
      plot.right,
      Math.max(inspection.from, inspection.to)
    );
    return (
      <rect
        className="altertable-chart-selection"
        x={left}
        y={plot.top}
        width={Math.max(0, right - left)}
        height={plot.bottom - plot.top}
      />
    );
  }
  const px =
    index !== undefined
      ? layout.x[index]
      : peerTime !== undefined && layout.timeToX
        ? layout.timeToX(peerTime)
        : undefined;
  if (px === undefined || px < plot.left - 1 || px > plot.right + 1)
    return null;
  return (
    <g
      className="altertable-chart-active"
      data-peer={peer || undefined}
      data-keyboard={inspection.kind === 'keyboard' || undefined}
      data-atbl-internal-linked-cursor={peer || undefined}
    >
      {band && layout.band > 2 ? (
        <rect
          className="altertable-chart-band"
          x={px - layout.band / 2}
          y={plot.top}
          width={layout.band}
          height={plot.bottom - plot.top}
        />
      ) : (
        <line
          className="altertable-chart-crosshair"
          x1={px}
          x2={px}
          y1={plot.top}
          y2={plot.bottom}
        />
      )}
      {index !== undefined &&
        layout.shapes.map(shape => {
          if (!shape.line) return null;
          const py = shape.y[index] ?? NaN;
          if (!Number.isFinite(py)) return null;
          return (
            <g key={shape.series.id} style={{ color: shape.series.color }}>
              {/* Keyboard focus rings the point it reads, like a focused control. */}
              {inspection.kind === 'keyboard' && (
                <circle
                  className="altertable-chart-halo"
                  cx={px}
                  cy={py}
                  r={9}
                />
              )}
              <circle
                className="altertable-chart-dot"
                cx={px}
                cy={py}
                r={4.5}
              />
            </g>
          );
        })}
    </g>
  );
}

type ChartTooltipProps<Row> = {
  frame: RefObject<ComponentRef<'div'> | null>;
  layout: ChartLayout;
  data: ChartData<Row>;
  index: number;
  hidden: ReadonlySet<string>;
  comparisonLabel: string;
  touch: boolean;
  hint: string | undefined;
  content: ((reading: ChartReading<Row>) => ReactNode) | undefined;
};

/** One tooltip per chart, beside the inspected sample and clear of the pointer. */
function ChartTooltip<Row>({
  frame,
  layout,
  data,
  index,
  hidden,
  comparisonLabel,
  touch,
  hint,
  content,
}: ChartTooltipProps<Row>) {
  const px = layout.x[index] ?? 0;
  const {
    // oxlint-disable-next-line typescript/unbound-method -- Floating UI binds these setters.
    refs: { setFloating, setPositionReference },
    floatingStyles,
    update,
  } = useFloating({
    placement: touch ? 'top' : 'right-start',
    strategy: 'fixed',
    // Follows the plot when the page scrolls or resizes under a keyboard reading.
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(touch ? 12 : { mainAxis: 16, crossAxis: 0 }),
      flip({ fallbackPlacements: ['left-start', 'top', 'bottom'] }),
      shift({ padding: 8 }),
    ],
  });
  useLayoutEffect(() => {
    setPositionReference({
      contextElement: frame.current ?? undefined,
      getBoundingClientRect() {
        const rect = frame.current?.getBoundingClientRect();
        return new DOMRect(
          (rect?.left ?? 0) + px,
          (rect?.top ?? 0) + layout.plot.top,
          0,
          0
        );
      },
    });
    update();
  }, [setPositionReference, update, frame, px, layout.plot.top]);
  const reading = readSample(data, index, hidden, comparisonLabel);
  // The top layer draws above dialogs, sheets, and any card that clips the chart.
  // Stable, so React does not detach and reattach the tooltip on every render.
  const showInTopLayer = useCallback(
    (element: ComponentRef<'span'> | null) => {
      setFloating(element);
      if (element?.isConnected && !element.matches(':popover-open'))
        element.showPopover();
    },
    [setFloating]
  );
  return (
    <FloatingPortal>
      <TooltipSurface
        ref={showInTopLayer}
        popover="manual"
        role="tooltip"
        className="altertable-chart-tooltip"
        style={floatingStyles}
      >
        {content ? content(reading) : <ChartTooltipContent reading={reading} />}
        {hint && <span className="altertable-chart-tooltip-hint">{hint}</span>}
      </TooltipSurface>
    </FloatingPortal>
  );
}

export type ChartToolbarState = {
  /** The time window shown, or null when every row is. */
  zoom: ChartRange | null;
  resetZoom: () => void;
};

/** The chart's own toolbar: Reset zoom, while zoomed in. */
export function ChartToolbarContent({ zoom, resetZoom }: ChartToolbarState) {
  return (
    zoom && (
      <Button variant="elevated" size="compact" onClick={resetZoom}>
        Reset zoom
      </Button>
    )
  );
}
