import { dateTimeFormat } from '@altertable/data-app/format';
import {
  autoUpdate,
  flip,
  FloatingPortal,
  offset,
  shift,
  useFloating,
  type ReferenceType,
} from '@floating-ui/react';
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';

import {
  runAction,
  type MenuRequest,
  type MenuSections,
} from './action-menu.tsx';
import { Button } from './Button.tsx';
import {
  chartLinkStore,
  useLinkState,
  usePointLink,
  type ChartLink,
} from './chart-link.ts';
import { formatterFor, shortFormatterFor } from './chart-model.ts';
import { unitFor, withUnit, type ChartUnit } from './chart-unit.ts';
import { shareText } from './chart-value-format.ts';
import { classNames } from './classNames.ts';
import { hasLabel, useShownItems } from './data-warnings.ts';
import { followDirection } from './direction.ts';
import type { ItemActions } from './ExplorationActionControl.tsx';
import { frameHeight, useFrameSize } from './frame-size.ts';
import {
  ControlIcon,
  ZoomInIcon,
  ZoomOutIcon,
  ZoomToFitIcon,
} from './icons.ts';
import { assertAuthoring } from './invariant.ts';
import { useItemMenu } from './item-menu.tsx';
import { useOutsidePointerDown } from './outside-pointer.ts';
import { Placeholder, type DataStateProps } from './Placeholder.tsx';
import { RankedList } from './RankedList.tsx';
import { fieldReader, type RowField } from './row-field.ts';
import { Tooltip } from './Tooltip.tsx';
import { TooltipSurface } from './TooltipSurface.tsx';
import type { SharedProps, SpecProps } from './visualization-props.ts';
import { useStaticMode } from './VisualizationProvider.tsx';
import { getCountries, toCountryCode } from './world-map/geography.ts';
import type {
  WorldMapProjection,
  WorldMapPulse,
} from './world-map/renderer.ts';
import { useWorldMapRenderer } from './world-map/use-renderer.ts';

export type { WorldMapProjection, WorldMapPulse };

type WorldMapSpec = SpecProps<'world-map'>;

export type WorldMapProps<Row> = Omit<DataStateProps, 'empty'> &
  SharedProps<
    Row,
    Omit<WorldMapSpec, 'selected' | 'height'>,
    {
      country: RowField<Row, string | null | undefined>;
      inView: string | null;
      daylightAt: Date | null;
    }
  > & {
    ariaLabel: string;
    /** Countries that read as chosen, such as the active filter; the others recede.
     * A list of codes also holds for countries that have no row right now. */
    selected?: RowField<Row, boolean> | readonly string[];
    /** Lights the country that linked charts point at by its code, such as the row
     * of a `RankedList` whose `id` is the code, and brings it into view once the
     * reader rests there. Pointing at a country marks it in them. */
    link?: ChartLink;
    /** What is happening right now, such as visitors as they arrive. Each one
     * pulses in its country for as long as it is listed. */
    pulses?: readonly WorldMapPulse[];
    /** The drawing's height in pixels, a function of its width, or `fill` for the
     * height of its parent, such as a full-screen panel. Defaults to half its
     * width, within limits. */
    height?: WorldMapSpec['height'] | ((width: number) => number) | 'fill';
    /** Actions for a country. A sole action, or the one marked `primary`, runs on press. */
    itemActions?: ItemActions<Row>;
    /** More entries for a country's menu, after its actions and before copying. */
    menu?: (row: Row) => MenuSections;
    /** Draws a country's menu, in place of the provider's `renderMenu`. */
    renderMenu?: (row: Row, request: MenuRequest) => ReactNode;
    /** Draws the tooltip for a country or a crowd of them; the map places it. Render
     * `<WorldMapTooltipContent reading={reading} />` inside to extend it. */
    tooltip?: (reading: WorldMapReading<Row>) => ReactNode;
    /** Styles the tooltip's surface, which floats over the page, outside the map. */
    tooltipClassName?: string;
    /** Laid over the map. Defaults to `<WorldMapZoomControls />` in its corner;
     * render it inside to add to it. A static map says when its daylight is instead. */
    overlay?: ReactNode;
    /** What to say when there is no data. Defaults to "No data"; `null` shows the
     * plain world, such as behind something else. */
    empty?: ReactNode;
    /** Stands in, under the overlay, for a map the browser can't draw; `null` for
     * nothing. Defaults to a `RankedList` of the rows, without the overlay. */
    fallback?: ReactNode;
  };

type WorldMapAmount = {
  label: string;
  value: number;
  /** The value with its unit, such as "5,400 visitors". */
  text: string;
  /** The fraction of every row's total, from 0 to 1. */
  share: number;
  /** The share as a percentage, such as "54%". */
  shareText: string;
};

/** One country, with its values formatted. */
export type WorldMapCountry<Row> = WorldMapAmount & {
  row: Row;
  /** Its ISO 3166-1 alpha-2 code. */
  country: string;
};

/** What a tooltip reads: one country, or several drawn as one bubble because
 * they are too close to tell apart until the map zooms in. */
export type WorldMapReading<Row> =
  | (WorldMapCountry<Row> & { kind: 'row' })
  | (WorldMapAmount & {
      kind: 'rows';
      /** Largest first. */
      countries: readonly WorldMapCountry<Row>[];
    });

/** Shows an amount per country as bubbles on a world map or a globe. Crowded
 * countries share a bubble until people zoom in or press it. In static mode, a
 * list gives the values that pointing would, unless linked charts already do. */
export function WorldMap<Row>({
  ariaLabel,
  rows,
  country: countryField,
  label: labelField,
  value: valueField,
  unit,
  valueFormat,
  projection = 'flat',
  maxValue,
  selected: selectedField,
  link,
  inView,
  daylightAt,
  pulses,
  color = 'var(--atbl-chart-1)',
  height,
  itemActions,
  menu: menuEntries,
  renderMenu,
  tooltip = reading => <WorldMapTooltipContent reading={reading} />,
  tooltipClassName,
  overlay = <DefaultOverlay daylightAt={daylightAt} />,
  loading = false,
  empty,
  fallback,
  className,
}: WorldMapProps<Row>) {
  const read = useMemo(() => {
    const country = fieldReader(countryField);
    const label = labelField && fieldReader(labelField);
    const value = fieldReader(valueField);
    return rows.map(row => {
      const code = toCountryCode(country(row) ?? '');
      return {
        row,
        country: code,
        label: label ? label(row) : countryName(code),
        value: value(row),
      };
    });
  }, [rows, countryField, labelField, valueField]);
  const shown = useShownItems(ariaLabel, 'rows', read, (item, unique) => {
    if (!getCountries().centers.has(item.country))
      return 'without a known ISO 3166-1 alpha-2 country code (in the total, as an unknown location)';
    if (!hasLabel(item.label)) return 'with a blank label';
    if (!Number.isFinite(item.value)) return 'with a non-finite value';
    if (item.value < 0) return 'with a negative value';
    return unique(item.country) && 'with a repeated country';
  });
  const { countries, unknown, total } = useMemo(() => {
    const format = formatterFor(valueFormat);
    const unknown = sumValues(
      read.filter(
        ({ country, value }) =>
          !getCountries().centers.has(country) && value > 0 && value < Infinity
      )
    );
    const total = sumValues(shown) + unknown;
    // The largest ones are named first, and reached first by keyboard.
    const countries = shown
      .toSorted((a, b) => b.value - a.value)
      .map((item): WorldMapCountry<Row> => ({
        ...item,
        ...amountOf(item.value, total, format, unit),
      }));
    return {
      countries,
      unknown: unknown > 0 && {
        label: 'Unknown location',
        ...amountOf(unknown, total, format, unit),
      },
      total,
    };
  }, [read, shown, valueFormat, unit]);
  const selectedCodes = readSelected(selectedField, countries);

  const store = link && chartLinkStore(link);
  const { source, point } = usePointLink(store, key =>
    countries.some(({ country }) => country === key)
  );
  const { position } = useLinkState(store);
  const linked =
    position && position.source !== source && typeof position.key === 'string'
      ? toCountryCode(position.key)
      : null;
  const rested = useRested(linked);

  const isStatic = useStaticMode();
  const tooltipId = useId();
  const frameRef = useRef<ComponentRef<'div'>>(null);
  const size = useFrameSize(frameRef);
  const [supported, setSupported] = useState(true);
  // A capture can't scroll a list, so it takes the height of all its rows.
  const fits = supported || !isStatic;
  // The canvas takes no focus, so its actions return it to the country's control.
  const [controls] = useState(() => new Map<string, ComponentRef<'button'>>());
  const [tabStop, setTabStop] = useState<string | null>(null);
  const [focusedCode, setFocused] = useState<string | null>(null);
  // The control of a country that leaves the rows goes without a blur.
  const focused = countries.some(({ country }) => country === focusedCode)
    ? focusedCode
    : null;
  const menu = useItemMenu<WorldMapCountry<Row>>({
    ariaLabel,
    itemActions: itemActions && (({ row }) => itemActions(row)),
    menu: menuEntries && (({ row }) => menuEntries(row)),
    renderMenu: renderMenu && (({ row }, request) => renderMenu(row, request)),
    describe: item => ({ label: item.label, reading: readingOf(item) }),
    table: () => [
      ['Country', unitFor(unit), 'Share'],
      ...[...countries, ...(unknown ? [unknown] : [])].map(item => [
        item.label,
        String(item.value),
        item.shareText,
      ]),
    ],
  });

  function press(item: WorldMapCountry<Row>, at: { x: number; y: number }) {
    const control = controls.get(item.country);
    if (!control) return;
    const primary = menu.primary(item);
    if (primary) runAction(primary, control);
    else if (menu.hasActions(item)) menu.open(item, control, at);
  }

  const state = loading
    ? 'loading'
    : countries.length === 0 && empty !== null
      ? 'empty'
      : 'ready';
  const tabStopIndex = Math.max(
    0,
    countries.findIndex(({ country }) => country === tabStop)
  );
  // Linked charts beside the map already rank its countries.
  const summary =
    isStatic && supported && state === 'ready' && size && !link
      ? summaryLayout(size.width, height)
      : null;
  const listProps = {
    ariaLabel,
    countries,
    unknown,
    total,
    unit,
    valueFormat,
    selected: selectedField && selectedCodes,
    color,
  };
  return (
    <figure
      className={classNames('altertable-world-map', className)}
      aria-label={ariaLabel}
      aria-busy={loading || undefined}
      data-state={state}
      data-expanded={!fits || summary !== null || undefined}
      data-summary={summary?.side}
      style={
        height === undefined || !fits || summary
          ? undefined
          : {
              height:
                height === 'fill' ? '100%' : frameHeight(height, size?.width),
              minHeight: 0,
              maxHeight: 'none',
            }
      }
    >
      <div ref={frameRef} className="altertable-world-map-measure" />
      {supported ? (
        <div
          className="altertable-world-map-drawing"
          style={summary ? { height: summary.mapHeight } : undefined}
        >
          <WorldMapPlot
            countries={state === 'ready' ? countries : []}
            total={total}
            unit={unit}
            valueFormat={valueFormat}
            projection={projection}
            maxValue={maxValue}
            selected={selectedCodes}
            highlighted={focused ?? linked}
            menuCountry={menu.openItem?.country ?? null}
            onPoint={point}
            inView={
              focused ??
              rested ??
              (inView === undefined
                ? (selectedCodes[0] ?? null)
                : inView && toCountryCode(inView))
            }
            isFramed={isStatic && inView === undefined}
            daylightAt={daylightAt}
            pulses={loading ? undefined : pulses}
            color={color}
            tooltip={tooltip}
            tooltipClassName={tooltipClassName}
            tooltipId={tooltipId}
            overlay={overlay}
            canPress={item => menu.hasActions(item)}
            onPress={press}
            onMenu={(item, at) => {
              const control = controls.get(item.country);
              if (control) menu.open(item, control, at);
            }}
            onUnsupported={() => setSupported(false)}
          >
            {state === 'ready' &&
              countries.map((item, index) => {
                const { onKeyDown, ...trigger } = menu.triggerProps(item);
                return (
                  <button
                    key={item.country}
                    type="button"
                    className="altertable-world-map-country"
                    data-atbl-focus="inset"
                    tabIndex={index === tabStopIndex ? 0 : -1}
                    aria-label={`${item.label}: ${readingOf(item)}`}
                    aria-describedby={
                      focused === item.country ? tooltipId : undefined
                    }
                    ref={control => {
                      if (control) controls.set(item.country, control);
                      else controls.delete(item.country);
                    }}
                    {...trigger}
                    onFocus={event => {
                      setTabStop(item.country);
                      if (!event.currentTarget.matches(':focus-visible'))
                        return;
                      setFocused(item.country);
                      point(item.country);
                    }}
                    onBlur={() => {
                      setFocused(null);
                      point(null);
                    }}
                    onKeyDown={event => {
                      const next =
                        countries[nextIndex(event, index, countries.length)];
                      if (next === undefined || next === item) {
                        onKeyDown(event);
                        return;
                      }
                      event.preventDefault();
                      controls.get(next.country)?.focus();
                    }}
                  />
                );
              })}
          </WorldMapPlot>
          {state !== 'ready' && (
            <Placeholder loading={loading} empty={empty} shape={null} />
          )}
        </div>
      ) : fallback !== undefined ? (
        <>
          {fallback}
          <WorldMapOverlay zoom={noZoom}>{overlay}</WorldMapOverlay>
        </>
      ) : (
        <div className="altertable-world-map-list">
          <WorldMapList<Row>
            {...listProps}
            itemActions={itemActions && (({ row }) => itemActions(row))}
            menu={menuEntries && (({ row }) => menuEntries(row))}
            renderMenu={
              renderMenu && (({ row }, request) => renderMenu(row, request))
            }
            link={link}
            loading={loading}
            empty={empty}
          />
        </div>
      )}
      {summary && (
        <div className="altertable-world-map-summary">
          <WorldMapList {...listProps} lines={summary.lines} />
        </div>
      )}
      {menu.node}
    </figure>
  );
}

/** From this width, a static map leaves room for a list at its side. */
const SIDE_LIST_FROM_PX = 640;
/** The width of that list, with the gap before it. */
const SIDE_LIST_PX = 256;
/** Below this height, a list says more than the map it belongs to. */
const MIN_SUMMARY_MAP_PX = 160;
const LIST_HEADER_PX = 32;
const LIST_LINE_PX = 32;
const LINES_BELOW = 7;

type SummaryLayout = {
  side: 'end' | 'bottom';
  mapHeight: number;
  /** How many lines of countries and what is left of them fit. */
  lines: number;
};

/** Where a static map lists its countries, which no reader can point at; `null`
 * without room for them. */
function summaryLayout(
  width: number,
  height: WorldMapProps<unknown>['height']
): SummaryLayout | null {
  // The parent sets this height, and lays out what goes with the map.
  if (height === 'fill') return null;
  const isBeside = width >= SIDE_LIST_FROM_PX;
  const mapWidth = isBeside ? width - SIDE_LIST_PX : width;
  const mapHeight =
    height === undefined
      ? Math.min(560, Math.max(260, mapWidth / 2))
      : frameHeight(height, width);
  if (mapHeight < MIN_SUMMARY_MAP_PX) return null;
  return {
    side: isBeside ? 'end' : 'bottom',
    mapHeight,
    lines: isBeside
      ? Math.min(10, Math.floor((mapHeight - LIST_HEADER_PX) / LIST_LINE_PX))
      : LINES_BELOW,
  };
}

type WorldMapListProps<Row> = Pick<
  WorldMapProps<Row>,
  'unit' | 'valueFormat' | 'color' | 'link' | 'loading' | 'empty'
> & {
  ariaLabel: string;
  /** Largest first. */
  countries: readonly WorldMapCountry<Row>[];
  unknown: WorldMapAmount | false;
  total: number;
  selected: readonly string[] | undefined;
  itemActions?: ItemActions<WorldMapCountry<Row>>;
  menu?: (item: WorldMapCountry<Row>) => MenuSections;
  renderMenu?: (item: WorldMapCountry<Row>, request: MenuRequest) => ReactNode;
  /** The most lines to take. Countries past them share one. */
  lines?: number;
};

/** The total, the countries it comes from, and what is left of it. */
function WorldMapList<Row>({
  ariaLabel,
  countries,
  unknown,
  total,
  selected,
  lines = Infinity,
  unit,
  valueFormat,
  ...list
}: WorldMapListProps<Row>) {
  const format = formatterFor(valueFormat);
  const room = lines - (unknown ? 1 : 0);
  const named =
    countries.length > room ? countries.slice(0, room - 1) : countries;
  const others = countries.slice(named.length);
  const rest: WorldMapAmount[] = [];
  if (others.length > 0)
    rest.push({
      label: `${others.length} others`,
      ...amountOf(sumValues(others), total, format, unit),
    });
  if (unknown) rest.push(unknown);
  return (
    <>
      {countries.length > 0 && (
        <p className="altertable-world-map-total">
          {withUnit(format(total), total, unit)}
        </p>
      )}
      <RankedList<WorldMapCountry<Row>>
        {...list}
        ariaLabel={ariaLabel}
        rows={named}
        id="country"
        label="label"
        value="value"
        detail="shareText"
        unit={unit}
        valueFormat={valueFormat}
        selected={selected && (({ country }) => selected.includes(country))}
      />
      {countries.length > 0 &&
        rest.map(item => (
          <div
            key={item.label}
            className="altertable-ranked-row altertable-world-map-rest"
          >
            <span className="altertable-ranked-label">{item.label}</span>
            <span className="altertable-ranked-detail">{item.shareText}</span>
            <span className="altertable-ranked-value">
              {format(item.value)}
            </span>
          </div>
        ))}
    </>
  );
}

type DefaultOverlayProps = { daylightAt: Date | null | undefined };

/** Zoom controls, or the time of the daylight on a picture, which can't zoom. */
function DefaultOverlay({ daylightAt }: DefaultOverlayProps) {
  if (!useStaticMode()) return <WorldMapZoomControls />;
  if (!daylightAt || Number.isNaN(daylightAt.getTime())) return null;
  const time = dateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'UTC',
  }).format(daylightAt);
  return (
    <span className="altertable-world-map-caption">Daylight at {time} UTC</span>
  );
}

function readSelected<Row>(
  selected: WorldMapProps<Row>['selected'],
  countries: readonly WorldMapCountry<Row>[]
): readonly string[] {
  if (selected === undefined) return nowhere;
  if (isCodes(selected)) return selected.map(toCountryCode);
  const isSelected = fieldReader(selected);
  return countries
    .filter(({ row }) => isSelected(row))
    .map(({ country }) => country);
}

/** `Array.isArray` does not narrow read-only lists. */
function isCodes(selected: unknown): selected is readonly string[] {
  return Array.isArray(selected);
}

/** Long enough to cross a list without meaning to stop on its rows. */
const REST_MS = 350;
/** Long enough to reach another row, or come back, before letting go. */
const LEAVE_MS = 700;

/** A place once the reader rests on it, until they have left for good. */
function useRested(place: string | null): string | null {
  const [rested, setRested] = useState<string | null>(null);
  useEffect(() => {
    const timeout = setTimeout(
      () => setRested(place),
      place === null ? LEAVE_MS : REST_MS
    );
    return () => clearTimeout(timeout);
  }, [place]);
  return rested;
}

let countryNames: Intl.DisplayNames | undefined;

/** The English name of a country, or its code when it has none. */
function countryName(code: string) {
  if (!/^[A-Z]{2}$/.test(code)) return code;
  countryNames ??= new Intl.DisplayNames('en-US', { type: 'region' });
  return countryNames.of(code) ?? code;
}

function sumValues(items: readonly { value: number }[]) {
  return items.reduce((sum, { value }) => sum + value, 0);
}

function amountOf(
  value: number,
  total: number,
  format: (value: number) => string,
  unit: ChartUnit
) {
  const share = total > 0 ? value / total : 0;
  return {
    value,
    text: withUnit(format(value), value, unit),
    share,
    shareText: shareText(share),
  };
}

function readingOf({ text, shareText }: WorldMapAmount) {
  return `${text} · ${shareText}`;
}

/** Where a key moves from `index`; `index` itself when it moves nowhere. */
function nextIndex(
  { key }: KeyboardEvent,
  index: number,
  count: number
): number {
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  if (key === 'ArrowRight' || key === 'ArrowDown')
    return Math.min(count - 1, index + 1);
  if (key === 'ArrowLeft' || key === 'ArrowUp') return Math.max(0, index - 1);
  return index;
}

type WorldMapPlotProps<Row> = Pick<
  WorldMapProps<Row>,
  | 'unit'
  | 'valueFormat'
  | 'maxValue'
  | 'daylightAt'
  | 'pulses'
  | 'overlay'
  | 'tooltipClassName'
> &
  Required<Pick<WorldMapProps<Row>, 'projection' | 'color' | 'tooltip'>> & {
    /** Largest first. */
    countries: readonly WorldMapCountry<Row>[];
    total: number;
    selected: readonly string[];
    highlighted: string | null;
    /** Stays lit under its menu, where the pointer no longer reaches the map. */
    menuCountry: string | null;
    inView: string | null;
    isFramed: boolean;
    tooltipId: string;
    canPress: (item: WorldMapCountry<Row>) => boolean;
    onPress: (item: WorldMapCountry<Row>, at: { x: number; y: number }) => void;
    onMenu: (item: WorldMapCountry<Row>, at: { x: number; y: number }) => void;
    /** The country under the pointer, or none when it is elsewhere or on several. */
    onPoint: (country: string | null) => void;
    onUnsupported: () => void;
    /** The control for each country, reached before the overlay. */
    children: ReactNode;
  };

const nowhere: readonly string[] = [];
/** One list for every map without pulses, so it reads as unchanged. */
const noPulses: readonly WorldMapPulse[] = [];

/** The canvases and what follows the pointer over them, apart from the controls
 * for each country, which pointing leaves as they are. */
function WorldMapPlot<Row>({
  countries,
  total,
  unit,
  valueFormat,
  projection,
  maxValue,
  selected,
  highlighted,
  menuCountry,
  inView,
  isFramed,
  daylightAt,
  pulses,
  color,
  tooltip,
  tooltipClassName,
  tooltipId,
  overlay,
  canPress,
  onPress,
  onMenu,
  onPoint,
  onUnsupported,
  children,
}: WorldMapPlotProps<Row>) {
  const byCode = useMemo(
    () => new Map(countries.map(item => [item.country, item])),
    [countries]
  );
  const items = useMemo(
    () =>
      countries.map(({ country, label, value }) => ({
        id: country,
        label,
        value,
      })),
    [countries]
  );
  /** The country under the pointer, or a cluster's countries, largest first. */
  const [pointed, setPointed] = useState(nowhere);
  function pointAt(codes: readonly string[]) {
    setPointed(codes);
    onPoint(codes.length === 1 ? (codes[0] ?? null) : null);
  }
  const [zoomLimit, setZoomLimit] = useState<WorldMapZoom['limit']>('min');
  // A place may be behind the globe or out of view, where nothing can name it.
  const [placed, setPlaced] = useState(false);
  const anchorRef = useRef<ComponentRef<'span'>>(null);
  const lit = menuCountry ?? highlighted;
  const highlightedCodes =
    menuCountry === null && pointed.length > 0
      ? pointed
      : lit === null
        ? nowhere
        : [lit];
  const inspected = highlightedCodes.flatMap(code => byCode.get(code) ?? []);
  const inspectedKey = highlightedCodes.join(' ');
  // Escape hides the tooltip until something else is inspected.
  const [dismissed, setDismissed] = useState<string | null>(null);
  if (dismissed !== null && dismissed !== inspectedKey) setDismissed(null);
  const open =
    placed &&
    inspected.length > 0 &&
    dismissed === null &&
    menuCountry === null;

  const { canvasRef, mapCanvasRef, rendererRef } = useWorldMapRenderer({
    scene: {
      projection,
      items,
      // Without values to compare, any scale draws nothing.
      maxValue: maxValue && maxValue > 0 ? maxValue : items[0]?.value || 1,
      selectedIds: selected,
      highlightedIds: highlightedCodes,
      focusedId: inView,
      isFramed,
      pulses: pulses ?? noPulses,
      daylightAt: daylightAt ?? null,
    },
    color,
    formatValue: shortFormatterFor(valueFormat, formatterFor(valueFormat)),
    canSelect: code => {
      const item = byCode.get(code);
      return item !== undefined && canPress(item);
    },
    onHighlight: pointAt,
    onSelect: (code, at) => {
      const item = byCode.get(code);
      if (item) onPress(item, at);
    },
    onZoomLimitChange: setZoomLimit,
    onLabelMove: position => {
      setPlaced(position !== null);
      if (anchorRef.current && position)
        anchorRef.current.style.transform = `translate(${position.x}px, ${position.y}px)`;
    },
    onUnsupported,
  });
  useOutsidePointerDown(
    pointed.length > 0,
    () => [canvasRef.current],
    () => pointAt(nowhere)
  );
  const dismiss = useEffectEvent(() => setDismissed(inspectedKey));
  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      dismiss();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);
  const zoom = useMemo(
    (): WorldMapZoom => ({
      limit: zoomLimit,
      change: change => rendererRef.current?.zoom(change),
    }),
    [zoomLimit, rendererRef]
  );

  return (
    <>
      {/* Each country's own control reads and acts on it; the canvases are a
          pointer's way to the same. */}
      <div className="altertable-world-map-plot" aria-hidden="true">
        <canvas ref={mapCanvasRef} />
        <canvas
          ref={canvasRef}
          onContextMenu={event => {
            const item =
              pointed.length === 1 ? byCode.get(pointed[0] ?? '') : undefined;
            if (!item) return;
            event.preventDefault();
            // Lifting what opened the menu must not press the country as well.
            rendererRef.current?.cancelPress();
            onMenu(item, { x: event.clientX, y: event.clientY });
          }}
        />
        <span ref={anchorRef} className="altertable-world-map-anchor" />
      </div>
      {children}
      <WorldMapOverlay zoom={zoom}>{overlay}</WorldMapOverlay>
      {open && (
        <WorldMapTooltip
          id={tooltipId}
          anchorRef={anchorRef}
          className={tooltipClassName}
        >
          {tooltip(
            readingFor(inspected, value =>
              amountOf(value, total, formatterFor(valueFormat), unit)
            )
          )}
        </WorldMapTooltip>
      )}
    </>
  );
}

type WorldMapOverlayProps = { zoom: WorldMapZoom; children: ReactNode };

function WorldMapOverlay({ zoom, children }: WorldMapOverlayProps) {
  if (!children) return null;
  return (
    <WorldMapZoomContext value={zoom}>
      <div className="altertable-world-map-overlay">{children}</div>
    </WorldMapZoomContext>
  );
}

/** One country's own reading, or the total of several. */
function readingFor<Row>(
  countries: readonly WorldMapCountry<Row>[],
  amount: (value: number) => Omit<WorldMapAmount, 'label'>
): WorldMapReading<Row> {
  const [first] = countries;
  if (first && countries.length === 1) return { ...first, kind: 'row' };
  return {
    ...amount(sumValues(countries)),
    kind: 'rows',
    label: `${countries.length} countries`,
    countries,
  };
}

type WorldMapTooltipProps = {
  id: string;
  anchorRef: RefObject<ComponentRef<'span'> | null>;
  className?: string;
  children: ReactNode;
};

/** Floats over the page, following its place as the map moves. */
function WorldMapTooltip({
  id,
  anchorRef,
  className,
  children,
}: WorldMapTooltipProps) {
  const [dialog, setDialog] = useState<ComponentRef<'dialog'> | null>(null);
  const {
    // oxlint-disable-next-line typescript/unbound-method -- Floating UI binds these setters.
    refs: { setFloating, setReference },
    floatingStyles,
  } = useFloating({
    open: true,
    placement: 'top',
    strategy: 'fixed',
    whileElementsMounted: followEachFrame,
    middleware: [offset(12), flip({ padding: 12 }), shift({ padding: 12 })],
  });
  const floatingRef = useCallback(
    (element: ComponentRef<'div'> | null) => {
      followDirection(element, anchorRef);
      setFloating(element);
    },
    [anchorRef, setFloating]
  );
  useLayoutEffect(() => {
    setReference(anchorRef.current);
    setDialog(anchorRef.current?.closest('dialog') ?? null);
  }, [setReference, anchorRef]);
  if (children === null || children === undefined || children === false)
    return null;
  return (
    <FloatingPortal root={dialog ?? undefined}>
      {/* Placed apart from its surface, whose styles may animate a transform. */}
      <div
        ref={floatingRef}
        className="altertable-world-map-tooltip"
        style={floatingStyles}
      >
        <TooltipSurface
          id={id}
          role="tooltip"
          data-variant="chart"
          className={className}
        >
          {children}
        </TooltipSurface>
      </div>
    </FloatingPortal>
  );
}

function followEachFrame(
  reference: ReferenceType,
  floating: HTMLElement,
  update: () => void
) {
  return autoUpdate(reference, floating, update, { animationFrame: true });
}

export type WorldMapTooltipContentProps = {
  reading: WorldMapReading<unknown>;
};

/** A crowd names this many of its countries, and counts the rest. */
const namedCountries = 4;

/** The map's own tooltip content, for custom tooltips that add to it. */
export function WorldMapTooltipContent({
  reading,
}: WorldMapTooltipContentProps) {
  const hidden =
    reading.kind === 'rows' ? reading.countries.length - namedCountries : 0;
  return (
    <>
      <strong>{reading.label}</strong>
      <span>{readingOf(reading)}</span>
      {reading.kind === 'rows' &&
        reading.countries.slice(0, namedCountries).map(item => (
          <span key={item.country}>
            {item.label}: {item.text}
          </span>
        ))}
      {hidden > 0 && (
        <span className="altertable-chart-tooltip-more">{hidden} more</span>
      )}
    </>
  );
}

export type WorldMapZoom = {
  /** `min` shows the whole world, `max` is as close as the map gets, and `null`
   * is in between. */
  limit: 'min' | 'max' | null;
  /** Zooms a step `in` or `out`, or shows everything again with `fit`. */
  change: (change: 'in' | 'out' | 'fit') => void;
};

/** Without a map, there is nothing to zoom. */
const noZoom: WorldMapZoom = { limit: 'min', change: () => {} };

const WorldMapZoomContext = createContext<WorldMapZoom | null>(null);

/** Zooms the `WorldMap` whose `overlay` the component is in, for controls of
 * your own. `<WorldMapZoomControls />` covers the usual ones. */
export function useWorldMapZoom(): WorldMapZoom {
  const zoom = use(WorldMapZoomContext);
  assertAuthoring(
    zoom,
    'Zoom a WorldMap from inside its overlay, with WorldMapZoomControls or useWorldMapZoom.'
  );
  return zoom;
}

export type WorldMapZoomControlsProps = {
  /** More controls for the map, after the zoom buttons. */
  children?: ReactNode;
  className?: string;
};

/** Zooms the `WorldMap` whose `overlay` it is in, from its bottom corner. */
export function WorldMapZoomControls({
  children,
  className,
}: WorldMapZoomControlsProps) {
  const zoom = useWorldMapZoom();
  // A picture of the map has nothing to press.
  if (useStaticMode()) return <>{children}</>;
  return (
    <fieldset
      aria-label="Zoom"
      className={classNames('altertable-world-map-controls', className)}
    >
      {zoomButtons.map(({ change, label, icon, endsAt }) => (
        <Tooltip
          key={change}
          content={change === 'fit' ? label : `${label}: ${zoomGesture}`}
          placement="top"
        >
          {/* It stays focusable at its limit, where focus would get lost. */}
          <Button
            variant="ghost"
            size="icon-compact"
            aria-label={label}
            aria-disabled={zoom.limit === endsAt || undefined}
            onClick={() => zoom.change(change)}
          >
            <ControlIcon icon={icon} />
          </Button>
        </Tooltip>
      ))}
      {children}
    </fieldset>
  );
}

const zoomGesture = '⌘ or Ctrl with scroll, or pinch';

const zoomButtons = [
  { change: 'out', label: 'Zoom out', icon: ZoomOutIcon, endsAt: 'min' },
  { change: 'in', label: 'Zoom in', icon: ZoomInIcon, endsAt: 'max' },
  {
    change: 'fit',
    label: 'Show the whole world',
    icon: ZoomToFitIcon,
    endsAt: 'min',
  },
] as const;
