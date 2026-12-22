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
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from 'react';

import {
  filledSections,
  primaryAction,
  useMenu,
  withOrigin,
  type MenuAnchor,
  type MenuSections,
  runAction,
  isContextMenuKey,
  itemTriggerProps,
} from './action-menu.tsx';
import { Button, PressButton } from './Button.tsx';
import { ChartFrameContext } from './chart-frame-context.ts';
import type { ChartXValue } from './chart-keys.ts';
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
  sampleRows,
  type ChartCallout,
  type ChartData,
  type ChartGroupedSeries,
  type ChartLayout,
  type ChartMark,
  type ChartSeries,
  type ChartValueFormat,
  type ChartXFormat,
  type SeriesData,
} from './chart-model.ts';
import { ChartRangeContext } from './chart-range.ts';
import {
  ChartTooltipContent,
  chartTable,
  describeReading,
  readingText,
  readSample,
  readValues,
  type ChartReading,
} from './chart-reading.tsx';
import { ChartLegend } from './ChartLegend.tsx';
import { classNames } from './classNames.ts';
import { useAuthoringWarning, useDataWarning } from './data-warnings.ts';
import {
  actionSections,
  type ItemActions,
} from './ExplorationActionControl.tsx';
import { plotHeight, useFrameSize } from './frame-size.ts';
import { AppIcon } from './icons.ts';
import { copyEntries, useCopy } from './item-menu.tsx';
import { useOutsidePointerDown } from './outside-pointer.ts';
import { Placeholder, type DataStateProps } from './Placeholder.tsx';
import { PlotLabel } from './PlotLabel.tsx';
import { PlotShape } from './PlotShape.tsx';
import { TooltipSurface } from './TooltipSurface.tsx';
import type { SharedProps, SpecProps } from './visualization-props.ts';

export type {
  ChartSeries,
  ChartGroupedSeries,
  ChartValueFormat,
  ChartCallout,
  ChartXValue,
};

type ChartSpec = SpecProps<'chart'>;
type SeriesTuple<
  Row,
  Series = Extract<ChartSpec['series'], readonly unknown[]>,
> = {
  readonly [Index in keyof Series]: ChartSeries<Row>;
};

export type ChartProps<Row> = SharedProps<
  Row,
  ChartSpec,
  {
    series: SeriesTuple<Row> | ChartGroupedSeries<Row>;
    xFormat?: ChartXFormat;
  }
> & {
  /** Names the measures and scope for assistive technology. */
  ariaLabel: string;
  /** Moves with other charts given the same link: hover, highlight, and zoom. */
  link?: ChartLink;
  /** Actions for the row under the reader's pointer or keyboard focus. A sole
   * action, or the one marked `primary`, runs when the reader clicks the sample.
   * With a grouped `series`, a sample holds a row per group: `rows` has them
   * all, and `row` is the first, for what they share, such as the x value. */
  itemActions?: (
    row: Row,
    rows: readonly Row[]
  ) => ReturnType<ItemActions<Row>>;
  /** Draws the tooltip's content for the inspected sample; the chart places it.
   * Wrap `ChartTooltipContent` to add to the default. */
  tooltip?: (reading: ChartReading<Row>) => ReactNode;
  /** Draws controls over the plot's top end, such as Reset zoom. Render
   * `<ChartToolbarContent {...state} />` inside to extend the default; return
   * `null` to draw none, such as when the widget header resets the zoom. */
  toolbar?: (state: ChartToolbarState) => ReactNode;
  /** More entries for a row's menu, after its actions and before copying: icons,
   * links, submenus, and checkboxes. An entry may be `primary` too. */
  menu?: (row: Row, rows: readonly Row[]) => MenuSections;
  /** The time window shown, to keep it in the URL or share it: `null` shows every
   * row. Without it, the chart zooms on its own, with its `link`. */
  zoom?: ChartRange | null;
  /** Called when the reader zooms in or resets, with the new window. */
  onZoomChange?: (range: ChartRange | null) => void;
  /** Called when the reader shows or hides a series, with every hidden ID. */
  onHiddenSeriesChange?: (ids: string[]) => void;
} & DataStateProps;

/** A window of time on a chart, from `start` to `end`. */
export type ChartRange = { start: Date; end: Date };

/** A labeled horizontal line, such as a goal or a limit. */
export type ChartReference = NonNullable<ChartSpec['references']>[number];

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
  xLabel,
  yLabel,
  categorical,
  orientation,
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
      ? 'group' in series
        ? `${built.skipped} rows with a blank x value or group, or a repeated pair of them, were skipped.`
        : `${built.skipped} rows with a blank or repeated x value were skipped. To draw a series per group, set \`group\` in \`series\`.`
      : undefined,
    built.skipped
  );
  const onlyBars = built.series.every(item => item.mark === 'bar');
  const horizontal = orientation === 'horizontal' && onlyBars;
  useAuthoringWarning(
    ariaLabel,
    orientation === 'horizontal' && !onlyBars
      ? "A horizontal chart draws only bars; showing columns. Set `mark: 'bar'` on every series."
      : undefined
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
    data.scale !== 'time' || horizontal
      ? null
      : suppliedZoom === undefined
        ? link.zoom
        : controlledZoom;
  const height = suppliedHeight ?? plotHeight(size?.width);
  const hasReferences = !!references?.length;
  const layout = useMemo(() => {
    // Without rows, axes would only show made-up ticks.
    if (!size || loading || data.keys.length === 0) return null;
    const { width, barRadius, measure } = size;
    const view = { hidden, zoom, barRadius, hasReferences };
    if (!horizontal) {
      const columns = layoutChart(
        data,
        { width, height },
        { ...view, horizontal: false },
        measure
      );
      if (orientation === 'vertical' || !namesNeedRows(data, columns))
        return columns;
    }
    return layoutChart(
      data,
      { width, height: horizontal ? suppliedHeight : undefined },
      { ...view, horizontal: true },
      measure
    );
  }, [
    data,
    size,
    height,
    suppliedHeight,
    hidden,
    zoom,
    loading,
    orientation,
    horizontal,
    hasReferences,
  ]);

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
  const sampleActions = useMemo(() => {
    if (!itemActions && !menuEntries) return undefined;
    return (index: number): MenuSections => {
      const row = data.rows[index] as Row;
      const rows = sampleRows(data, index);
      return filledSections([
        ...actionSections(itemActions?.(row, rows) ?? []),
        ...(menuEntries?.(row, rows) ?? []),
      ]);
    };
  }, [itemActions, menuEntries, data]);
  const declared: MenuSections =
    sampleActions && activeIndex !== undefined
      ? sampleActions(activeIndex)
      : [];
  const actionable = hasEntries(declared);
  const primary = primaryAction(declared);
  // Each sample gets a real button, named with its reading, so screen reader,
  // speech, and keyboard users reach every value and action directly.
  const controls = data.keys.length <= SAMPLE_CONTROL_LIMIT;
  const actionControls = controls && sampleActions !== undefined;
  const surface = useRef<ComponentRef<'div'>>(null);
  const menu = useMenu({ trackVisible: true });
  const openMenuRequest = menu.open;
  const menuOpen = menu.visible;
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
            layout?.end ?? data.keys.length,
            xLabel
          ),
      }),
    [
      copy,
      data,
      hidden,
      comparisonLabel,
      ariaLabel,
      xLabel,
      layout?.start,
      layout?.end,
    ]
  );
  const openSampleMenu = useCallback(
    (index: number, origin: HTMLElement | null, anchor: MenuAnchor) => {
      inspect({ kind: 'keyboard', index });
      openMenuRequest({
        label: sampleLabel(data, index),
        origin,
        anchor,
        sections: [
          ...withOrigin(sampleActions?.(index) ?? [], origin ?? undefined),
          ...copySections(index),
        ],
      });
    },
    [inspect, data, sampleActions, copySections, openMenuRequest]
  );
  /** Opens the menu for the inspected sample, from the plot. */
  function openMenu(anchor?: MenuAnchor) {
    const plot = surface.current;
    if (activeIndex === undefined || !layout || !plot) return;
    const bounds = plot.getBoundingClientRect();
    const center = layout.x[activeIndex] ?? 0;
    openSampleMenu(
      activeIndex,
      plot,
      anchor ??
        (layout.horizontal
          ? { x: bounds.left + 8, y: bounds.top + center - layout.plot.top }
          : { x: bounds.left + center - layout.plot.left, y: bounds.top + 8 })
    );
  }
  function runPrimaryAction() {
    if (primary) runAction(primary, surface.current ?? undefined);
    else if (actionable) openMenu();
  }

  const pointer = useRef<{ at: number; id: number; dragged: boolean } | null>(
    null
  );
  // A drag ends with a click on the control under the pointer; it must not run the control.
  const swallowClick = useRef(false);
  /** Where the pointer is along the axis the samples follow. */
  function alongSamples(event: PointerEvent<ComponentRef<'div'>>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return layout?.horizontal
      ? event.clientY - bounds.top
      : event.clientX - bounds.left;
  }
  function isControl(event: PointerEvent<ComponentRef<'div'>>) {
    return (
      event.target instanceof Element &&
      event.target.closest('.altertable-chart-toolbar') !== null
    );
  }
  function onPointerDown(event: PointerEvent<ComponentRef<'div'>>) {
    if (!layout || event.button !== 0 || isControl(event)) return;
    const at = alongSamples(event);
    pointer.current = { at, id: event.pointerId, dragged: false };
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
    const at = alongSamples(event);
    const press = pointer.current;
    const canSelect =
      layout.xToTime &&
      data.scale === 'time' &&
      event.pointerType === 'mouse' &&
      press;
    if (canSelect && (press.dragged || Math.abs(at - press.at) > 4)) {
      press.dragged = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      setInspection({ kind: 'selecting', from: press.at, to: at });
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
      layout.end,
      layout.horizontal !== null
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
  // An empty chart has nothing to toggle; a loading one keeps its key in place.
  const showLegend =
    // One group still needs its name; one measure is what the title names.
    (legendSeries.length > 1 || hasComparison || 'group' in series) &&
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
  // A chart that can zoom keeps room for what its toolbar shows once zoomed,
  // so resetting or zooming never moves the plot.
  const zoomable =
    data.scale === 'time' &&
    !horizontal &&
    !loading &&
    (zoom !== null ||
      toolbar({
        zoom: { start: new Date(0), end: new Date(1) },
        resetZoom: () => {},
      }) != null);

  const valueLabels =
    typeof yLabel === 'string' ? { start: yLabel, end: undefined } : yLabel;
  const sideways = layout ? layout.horizontal !== null : horizontal;

  return (
    <figure
      className={classNames('altertable-chart', className)}
      aria-label={ariaLabel}
      aria-busy={loading || undefined}
    >
      {/* The toolbar shares the legend's row, so it never covers the plot. */}
      <div
        className="altertable-chart-header"
        data-zoomable={zoomable || undefined}
      >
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
                  data-atbl-control="action"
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
      <AxisTitles
        side="top"
        start={sideways ? xLabel : valueLabels?.start}
        end={valueLabels?.end}
      />
      {/* oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- Pointer inspection of the whole plot; every value is also a button or reachable by keyboard. */}
      <div
        ref={frameRef}
        className="altertable-chart-frame"
        data-scale={sideways ? 'category' : data.scale}
        data-actionable={actionable || undefined}
        style={{ height: layout?.height ?? height }}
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
        {layout && size && (
          <>
            <svg
              className="altertable-chart-svg"
              width={size.width}
              height={layout.height}
              aria-hidden="true"
              focusable="false"
            >
              {/* Plot labels read the width to stay inside it. */}
              <ChartFrameContext value={size}>
                <ChartPlot
                  layout={layout}
                  grid={horizontalGrid}
                  labelControls={actionControls && hasLabelButtons(layout)}
                  references={references}
                  highlighted={highlighted}
                />
              </ChartFrameContext>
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
                  top: layout.plot.top,
                  height: layout.plot.bottom - layout.plot.top,
                  // Rows are read from their names to their values.
                  ...(layout.horizontal
                    ? { left: 0, width: '100%' }
                    : {
                        left: layout.plot.left,
                        width: layout.plot.right - layout.plot.left,
                      }),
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
        )}
        {(loading || data.keys.length === 0) && (
          <Placeholder
            loading={loading}
            empty={empty}
            shape={
              <PlotShape
                mark={placeholderMark(series)}
                horizontal={horizontal}
              />
            }
          />
        )}
        {controls && (
          <ChartSamples
            data={data}
            layout={layout}
            hidden={hidden}
            actions={sampleActions}
            openMenu={openSampleMenu}
            menuOpening={menu.isOpen}
            onInspect={inspectSample}
            onLeave={clear}
          />
        )}
        {menu.node}
      </div>
      <AxisTitles
        side="bottom"
        start={sideways ? valueLabels?.start : xLabel}
      />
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

type AxisTitlesProps = {
  side: 'top' | 'bottom';
  start: string | undefined;
  end?: string;
};

/** What the axes on one side of the plot measure. */
function AxisTitles({ side, start, end }: AxisTitlesProps) {
  if (start === undefined && end === undefined) return null;
  return (
    <div className="altertable-chart-axis-titles" data-side={side}>
      <span>{start}</span>
      {end !== undefined && <span>{end}</span>}
    </div>
  );
}

/** The mark a placeholder draws: bars if any series has them, then areas, then lines. */
function placeholderMark<Row>(series: ChartProps<Row>['series']): ChartMark {
  const all = 'group' in series ? [series] : series;
  const marks = all.map(item => item.mark ?? 'line');
  return marks.includes('bar')
    ? 'bar'
    : marks.includes('area')
      ? 'area'
      : 'line';
}

/** Longer series stay reachable by keyboard inspection instead of thousands of buttons. */
const SAMPLE_CONTROL_LIMIT = 400;

function hasEntries(sections: MenuSections) {
  return sections.some(section =>
    'kind' in section ? section.items.length > 0 : section.length > 0
  );
}

/** The sample a key moves inspection to, within the samples in view. */
function sampleStep(
  key: string,
  current: number,
  start: number,
  end: number,
  horizontal: boolean
) {
  if (end <= start) return undefined;
  const page = Math.max(1, Math.round((end - start) / 10));
  const moves: Record<string, number> = {
    ArrowRight: current + 1,
    ArrowLeft: current - 1,
    ...(horizontal && { ArrowDown: current + 1, ArrowUp: current - 1 }),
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

/** Whether a category chart's columns are too narrow for their names, which
 * would be thinned out or shortened. Rows give each name its own line. Only a
 * single series of bars turns: others keep the columns their author laid out. */
function namesNeedRows<Row>(data: ChartData<Row>, layout: ChartLayout) {
  if (data.scale !== 'category') return false;
  const [only, ...others] = data.series;
  if (!only || others.length > 0 || only.mark !== 'bar') return false;
  return (
    layout.xTicks.length < layout.end - layout.start ||
    layout.xTicks.some(tick => tick.label.endsWith('…'))
  );
}

/** Category labels become action menus where each sample has room for one. */
function hasLabelButtons(layout: ChartLayout) {
  return layout.horizontal
    ? layout.band >= 24 && layout.horizontal.names.length === layout.x.length
    : sampleWidth(layout) >= 28;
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
  actions: ((index: number) => MenuSections) | undefined;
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
  actions,
  openMenu,
  menuOpening,
  onInspect,
  onLeave,
}: ChartSamplesProps<Row>) {
  const columns = useRef(new Map<number, ComponentRef<'button'>>());
  const start = layout?.start ?? 0;
  const end = layout?.end ?? data.keys.length;
  const width = layout ? sampleWidth(layout) : 0;
  const labels = layout !== null && hasLabelButtons(layout);
  const horizontal = layout !== null && layout.horizontal !== null;
  function move(event: KeyboardEvent<ComponentRef<'button'>>, index: number) {
    const target = sampleStep(event.key, index, start, end, horizontal);
    if (target === undefined) return;
    event.preventDefault();
    columns.current.get(target)?.focus();
  }
  const samples: ReactNode[] = [];
  for (let index = start; index < end; index++) {
    const label = sampleLabel(data, index);
    const reading = summarize(data, index, hidden);
    const sections = actions?.(index) ?? [];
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
            !layout
              ? undefined
              : horizontal
                ? { left: 0, top: x - width / 2, width: '100%', height: width }
                : {
                    left,
                    top: layout.plot.top,
                    width: right - left,
                    height: layout.plot.bottom - layout.plot.top,
                  }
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
        {labels && actions && (
          <SampleLabel
            layout={layout}
            index={sampleIndex}
            label={label}
            onOpen={
              actionable
                ? target =>
                    openMenu(
                      sampleIndex,
                      target instanceof HTMLElement ? target : null,
                      target
                    )
                : undefined
            }
          />
        )}
      </div>
    );
  }
  return <div className="altertable-chart-samples">{samples}</div>;
}) as <Row>(props: ChartSamplesProps<Row>) => ReactNode;

type SampleLabelProps = {
  layout: ChartLayout;
  index: number;
  label: string;
  /** Opens the sample's menu; without it, the label is only text. */
  onOpen: ((target: Element) => void) | undefined;
};

/** A category's axis label, which opens its menu when it has actions. */
function SampleLabel({ layout, index, label, onOpen }: SampleLabelProps) {
  const row = layout.horizontal?.names[index];
  const width = row ? row.width : sampleWidth(layout);
  const shared = {
    className: 'altertable-chart-sample-label',
    'data-horizontal': row ? true : undefined,
    style: row
      ? { left: 0, top: row.y - 12, maxWidth: width }
      : {
          left: layout.x[index] ?? 0,
          top: layout.plot.bottom + 4,
          maxWidth: width,
        },
  };
  if (!onOpen)
    return (
      <span {...shared} aria-hidden="true">
        <span>{label}</span>
      </span>
    );
  // A name before its bars has its own width only, and a narrow column none.
  const hasChevron = row ? width === layout.width : width >= 56;
  return (
    <PressButton
      {...shared}
      variant="ghost"
      size="compact"
      aria-haspopup="menu"
      aria-label={`${label}: Actions`}
      onPress={event => onOpen(event.target)}
    >
      <span title={label}>{label}</span>
      {hasChevron && <AppIcon name="disclosure" size={12} />}
    </PressButton>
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
  return describeReading({ values: readValues(data, index, hidden) });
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
  highlighted: string | null;
};

const referenceHalfHeight = 9;
const referenceInset = 8;

/** Everything that changes with data, size, or view; inspection never re-renders it. */
const ChartPlot = memo(function ChartPlot({
  layout,
  grid,
  labelControls,
  references,
  highlighted,
}: ChartPlotProps) {
  const { plot, axes, xTicks, shapes, horizontal } = layout;
  const clipId = useId();
  const startAxis = axes.find(axis => axis.side === 'start');
  const endAxis = axes.find(axis => axis.side === 'end');
  const gridAxis = startAxis ?? endAxis;
  const highlightKnown =
    highlighted !== null &&
    shapes.some(shape => shape.series.owner === highlighted);
  const fade = horizontal ? null : lineFade(layout);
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
                {...lineAt(layout, gridAxis.toPixel(tick))}
                data-zero={tick === 0 || undefined}
              />
            )
        )}
      </g>
      {startAxis && !horizontal && (
        <g className="altertable-chart-axis" data-side="start">
          {startAxis.ticks.map((tick, index) => (
            <text
              key={tick}
              x={plot.left - 10}
              y={startAxis.toPixel(tick)}
              textAnchor="end"
              dominantBaseline="central"
            >
              {startAxis.labels[index]}
            </text>
          ))}
        </g>
      )}
      {endAxis && !horizontal && (
        <g className="altertable-chart-axis" data-side="end">
          {endAxis.ticks.map((tick, index) => (
            <text
              key={tick}
              x={plot.right + 10}
              y={endAxis.toPixel(tick)}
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
        const at = axis.toPixel(reference.value);
        const [low, high] = horizontal
          ? [plot.left, plot.right]
          : [plot.top, plot.bottom];
        if (at < low || at > high) return null;
        // The label sits on its line at the plot's end, kept inside the plot,
        // so the axis labels beside it never run into it. Across rows, it has
        // its own line above them.
        const labelY = horizontal
          ? referenceHalfHeight
          : Math.min(
              Math.max(at, plot.top + referenceHalfHeight),
              plot.bottom - referenceHalfHeight
            );
        return (
          <g
            key={`${reference.label}:${reference.value}`}
            className="altertable-chart-reference"
          >
            <line {...lineAt(layout, at)} />
            {reference.label && (
              <PlotLabel
                x={horizontal ? at : plot.right - referenceInset}
                y={labelY}
                anchor={horizontal ? 'middle' : 'end'}
                variant="note"
              >
                {reference.label}
              </PlotLabel>
            )}
          </g>
        );
      })}
      {horizontal ? (
        <RowText
          layout={layout}
          text={horizontal}
          labelControls={labelControls}
          highlighted={highlightKnown ? highlighted : null}
        />
      ) : (
        <ChartCallouts
          layout={layout}
          highlighted={highlightKnown ? highlighted : null}
        />
      )}
    </>
  );
});

/** A line across the plot at a value's pixel. */
function lineAt({ plot, horizontal }: ChartLayout, at: number) {
  return horizontal
    ? { x1: at, x2: at, y1: plot.top, y2: plot.bottom }
    : { x1: plot.left, x2: plot.right, y1: at, y2: at };
}

type RowTextProps = {
  layout: ChartLayout;
  text: NonNullable<ChartLayout['horizontal']>;
  labelControls: boolean;
  highlighted: string | null;
};

/** A horizontal chart's names, value ticks, and values. */
function RowText({ layout, text, labelControls, highlighted }: RowTextProps) {
  const { plot } = layout;
  return (
    <>
      <g className="altertable-chart-axis" data-side="rows">
        {(labelControls ? [] : text.names).map(name => (
          <text key={name.y} x={0} y={name.y} dominantBaseline="central">
            {name.label}
          </text>
        ))}
      </g>
      {(['start', 'end'] as const).map(side => (
        <g key={side} className="altertable-chart-axis" data-side={side}>
          {text.ticks[side].map(tick => (
            <text
              key={tick.x}
              x={tick.labelX}
              y={side === 'start' ? plot.bottom + 19 : plot.top - 12}
              textAnchor="middle"
            >
              {tick.label}
            </text>
          ))}
        </g>
      ))}
      {text.values.map(value => (
        <g
          key={`${value.owner}:${value.y}`}
          className="altertable-chart-value"
          data-dimmed={
            highlighted !== null && highlighted !== value.owner
              ? true
              : undefined
          }
        >
          <PlotLabel
            x={value.x}
            y={value.y}
            anchor={value.anchor}
            variant="note"
            color="var(--atbl-text)"
          >
            {value.label}
          </PlotLabel>
        </g>
      ))}
    </>
  );
}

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
      // Lower, a label below its point would cover the axis labels.
      const fitsBelow = py < plot.bottom - 28;
      const below =
        (fitsBelow &&
          (kind === 'min' || (kind === 'last' && neighbor < py - 1))) ||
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
          <PlotLabel
            x={px + (anchor === 'end' ? 4 : anchor === 'start' ? -4 : 0)}
            y={below ? py + 16 : py - 6}
            anchor={anchor}
            placement={below ? 'below' : 'above'}
            color={kind === 'last' ? series.color : undefined}
          >
            {series.short(series.values[index] ?? 0)}
          </PlotLabel>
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
  if (px === undefined) return null;
  if (layout.horizontal)
    return (
      <g
        className="altertable-chart-active"
        data-peer={peer || undefined}
        data-keyboard={inspection.kind === 'keyboard' || undefined}
      >
        <rect
          className="altertable-chart-band"
          x={0}
          y={px - layout.band / 2}
          width="100%"
          height={layout.band}
          rx={4}
        />
      </g>
    );
  if (px < plot.left - 1 || px > plot.right + 1) return null;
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
  const { x: px, y: py } = tooltipAnchor(layout, index, touch);
  const {
    // oxlint-disable-next-line typescript/unbound-method -- Floating UI binds these setters.
    refs: { setFloating, setPositionReference },
    floatingStyles,
    update,
  } = useFloating({
    placement: touch ? 'top' : layout.horizontal ? 'right' : 'right-start',
    strategy: 'fixed',
    // Follows the plot when the page scrolls or resizes under a keyboard reading.
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(touch ? 12 : { mainAxis: 16, crossAxis: 0 }),
      flip({ fallbackPlacements: ['left-start', 'top', 'bottom'] }),
      shift({ padding: 8 }),
    ],
  });
  // One reference for the tooltip's lifetime: moving between samples only
  // repositions, instead of restarting autoUpdate's ancestor observers.
  const anchor = useRef({ x: px, y: py });
  useLayoutEffect(() => {
    setPositionReference({
      get contextElement() {
        return frame.current ?? undefined;
      },
      getBoundingClientRect() {
        const rect = frame.current?.getBoundingClientRect();
        return new DOMRect(
          (rect?.left ?? 0) + anchor.current.x,
          (rect?.top ?? 0) + anchor.current.y,
          0,
          0
        );
      },
    });
  }, [setPositionReference, frame]);
  useLayoutEffect(() => {
    anchor.current = { x: px, y: py };
    update();
  }, [update, px, py]);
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

/** Beside a column at the plot's top, or at the end of a row's longest bar. */
function tooltipAnchor(layout: ChartLayout, index: number, touch: boolean) {
  const center = layout.x[index] ?? 0;
  if (!layout.horizontal) return { x: center, y: layout.plot.top };
  let end = layout.plot.left;
  for (const { y, bars, partialBars } of layout.shapes) {
    const at = y[index] ?? NaN;
    if ((bars || partialBars) && Number.isFinite(at)) end = Math.max(end, at);
  }
  return { x: end, y: touch ? center - layout.band / 2 : center };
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
