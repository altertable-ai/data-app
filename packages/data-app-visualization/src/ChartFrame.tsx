import {
  use,
  useId,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react';

import type { MenuSections } from './action-menu.tsx';
import { ChartFrameContext } from './chart-frame-context.ts';
import {
  dateTicks,
  formatterFor,
  type ChartValueFormat,
} from './chart-model.ts';
import {
  sampleAt,
  sampleElement,
  sampleProps,
} from './chart-sample-window.tsx';
import type {
  BandScale,
  ColorScale,
  LinearScale,
  TimeScale,
} from './chart-scales.ts';
import { ChartTooltip } from './ChartTooltip.tsx';
import { classNames } from './classNames.ts';
import { useAuthoringWarning } from './data-warnings.ts';
import type { ItemActions } from './ExplorationActionControl.tsx';
import { plotHeight, useFrameSize } from './frame-size.ts';
import { useItemMenu } from './item-menu.tsx';
import { Placeholder, type DataStateProps } from './Placeholder.tsx';
import { PlotLabel } from './PlotLabel.tsx';
import { PlotShape } from './PlotShape.tsx';
import { fieldReader, type RowField } from './row-field.ts';

export type ChartFrameProps<Row> = DataStateProps & {
  ariaLabel: string;
  /** What the chart draws: each row is one mark that people can inspect. */
  rows: readonly Row[];
  /** A row's name: it starts its accessible name, tooltip, and menu. */
  label: RowField<Row, string>;
  /** A row's values as text, a line per value, such as "Visits: 1,200".
   * It completes the accessible name and fills the tooltip and copies. */
  reading: RowField<Row, string>;
  /** Replaces the tooltip's content. Defaults to the label over the reading. */
  tooltip?: (row: Row) => ReactNode;
  /** Actions for a row. A sole action, or the one marked `primary`, runs on
   * press; every row also has a menu that copies it and every row. */
  itemActions?: ItemActions<Row>;
  /** More entries for a row's menu, after its actions and before copying. */
  menu?: (row: Row) => MenuSections;
  /** Where a mark sits when marks form rows and columns, so arrow keys move
   * along them instead of through the rows in order. */
  cell?: (row: Row) => { row: number; column: number };
  /** The drawing's height in pixels, or a function of its width. Defaults to
   * the height every other chart takes at that width. */
  height?: number | ((width: number) => number);
  /** Drawn faint while loading or empty: `columns` (default), `rows` for
   * bars across, `lines` for lines and areas, `cells` for a grid, or an SVG
   * whose parts have the class `altertable-placeholder-shape`. */
  shape?: 'columns' | 'rows' | 'lines' | 'cells' | ReactElement;
  /** Draws the chart in an `<svg>` of the frame's size. */
  children: (frame: ChartFrameState<Row>) => ReactNode;
  /** A key to the marks, such as a `<ColorLegend>` or a `<ChartLegend>`,
   * drawn above the plot at the gap every chart keeps; hidden while loading
   * or empty. */
  legend?: ReactNode;
  /** The legend entry a row belongs to. Pointing at the
   * `<ChartLegend.Item group>` with the same key picks out its marks. */
  group?: RowField<Row, string>;
  className?: string;
};

/** What a chart draws with: its size, a text measure, and its marks' props. */
export type ChartFrameState<Row> = {
  width: number;
  height: number;
  /** A text's width in pixels, to fit labels: in the axis font, or as a
   * `<PlotLabel>` of that `variant` draws it. */
  measure: (text: string, variant?: 'value' | 'note') => number;
  /** Props for the SVG element that draws `row`, such as a `<rect>`, a
   * `<circle>`, or a `<g>` around several shapes: they give it its tooltip,
   * menu, keyboard focus, and accessible name. Pass the row itself. */
  mark: (row: Row) => ChartMarkProps;
  /** Props for a drawing that belongs to a `group` but is no mark, such as a
   * line through a series' points: it recedes with the group's marks when
   * another legend entry is pointed at or another group's mark is focused. */
  inGroup: (group: string) => ChartGroupProps;
  /** A hatched fill for a mark without data, as `style={{ fill: missingFill }}`,
   * so missing values never read as zero; `<ColorLegend missing>` keys it. */
  missingFill: string;
  /** A fill for a mark that has not ended, such as an open incident: `color`
   * that fades out toward the open end, `right` or `up`. Pair it with a
   * `<PlotLabel variant="note">` that says so. */
  ongoingFill: (color: string, toward?: 'right' | 'up') => string;
};

export type ChartGroupProps = {
  className: string;
  'data-dim': true | undefined;
};

export type ChartMarkProps = {
  className: string;
  role: 'button';
  tabIndex: number;
  'aria-label': string;
  'aria-haspopup': 'menu' | undefined;
  'data-dim': true | undefined;
  onFocus: (event: FocusEvent<Element>) => void;
  onBlur: () => void;
  onKeyDown: (event: KeyboardEvent<Element>) => void;
  onClick: (event: MouseEvent<Element>) => void;
  onContextMenu: (event: MouseEvent<Element>) => void;
};

/** Draws a chart that no built-in chart covers, with what every chart has:
 * loading and empty states, tooltips, item menus with copying, and keyboard
 * navigation. Spread `mark(item)` on each item's element; draw the rest, such
 * as axes and labels, freely. Scales come from `scaleLinear`, `scaleBand`,
 * and `colorScale`; `<ChartAxis>` labels them. */
export function ChartFrame<Row>({
  ariaLabel,
  rows: items,
  label: labelField,
  reading: readingField,
  tooltip,
  itemActions,
  menu,
  cell,
  height: suppliedHeight,
  shape = 'columns',
  loading = false,
  empty,
  children,
  legend,
  group: groupField,
  className,
}: ChartFrameProps<Row>) {
  const label = fieldReader(labelField);
  const reading = fieldReader(readingField);
  const group = groupField === undefined ? undefined : fieldReader(groupField);
  const hatchId = useId();
  const frameRef = useRef<ComponentRef<'div'>>(null);
  const plotRef = useRef<ComponentRef<'svg'>>(null);
  const size = useFrameSize(frameRef);
  const indexes = useMemo(
    () => new Map(items.map((item, index) => [item, index])),
    [items]
  );
  const itemMenu = useItemMenu<Row>({
    ariaLabel,
    itemActions,
    menu,
    describe: item => ({ label: label(item), reading: reading(item) }),
    table: () =>
      [
        ['Label', 'Values'],
        ...items.map(item => [
          label(item),
          reading(item).replaceAll('\n', '; '),
        ]),
      ]
        .map(cells => cells.join('\t'))
        .join('\n'),
  });
  const move = useMemo(() => navigation(items, cell), [items, cell]);
  const [focused, setFocused] = useState<number | null>(null);
  const tabStop = focused !== null && focused < items.length ? focused : 0;
  const width = size?.width ?? 0;
  const height =
    typeof suppliedHeight === 'function'
      ? suppliedHeight(width)
      : (suppliedHeight ?? plotHeight(size?.width));
  const context = useMemo(
    () => (size ? { measure: size.measure, width: size.width } : null),
    [size]
  );

  // The frame draws keyboard focus itself: an outline would square off the
  // mark's bounding box and ignore the theme's radius.
  // It holds the focused mark's index, not its box, so the ring is measured
  // again when a resize moves the mark.
  // The legend entry under the pointer, whose marks stay while the rest recede.
  const [pointedGroup, setPointedGroup] = useState<string | null>(null);
  const [ringed, setRinged] = useState<number | null>(null);
  // The group in view: the legend entry pointed at, or the keyboard-focused
  // mark's, so either way its marks and its entry stand out.
  const ringedItem = ringed === null ? undefined : items[ringed];
  const shownGroup =
    pointedGroup ??
    (group && ringedItem !== undefined ? group(ringedItem) : null);
  const legendRef = useRef<ComponentRef<'div'>>(null);
  useLayoutEffect(() => {
    for (const entry of legendRef.current?.querySelectorAll('[data-group]') ??
      [])
      entry.toggleAttribute(
        'data-dim',
        shownGroup !== null && entry.getAttribute('data-group') !== shownGroup
      );
  }, [shownGroup]);

  function mark(item: Row): ChartMarkProps {
    const index = indexes.get(item);
    if (index === undefined)
      throw new Error(
        `${ariaLabel}: mark() was called with an item that is not in items.`
      );
    const trigger = itemMenu.triggerProps(item);
    return {
      ...sampleProps(index),
      className: 'altertable-chart-mark',
      role: 'button',
      tabIndex: index === tabStop ? 0 : -1,
      'aria-label': `${label(item)}: ${reading(item).replaceAll('\n', ', ')}`,
      'aria-haspopup': trigger['aria-haspopup'],
      'data-dim':
        (shownGroup !== null && group?.(item) !== shownGroup) || undefined,
      onFocus: event => {
        setFocused(index);
        setRinged(event.currentTarget.matches(':focus-visible') ? index : null);
      },
      onBlur: () => setRinged(null),
      onKeyDown: event => {
        const next = move(index, event.key);
        if (next !== undefined) {
          event.preventDefault();
          (sampleElement(plotRef.current, next) as HTMLElement | null)?.focus();
          return;
        }
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          (event.currentTarget as HTMLElement).dispatchEvent(
            new globalThis.MouseEvent('click', { bubbles: true })
          );
          return;
        }
        trigger.onKeyDown(event as KeyboardEvent<HTMLElement>);
      },
      onClick: event => trigger.onClick(event as MouseEvent<HTMLElement>),
      onContextMenu: event =>
        trigger.onContextMenu(event as MouseEvent<HTMLElement>),
    } as ChartMarkProps;
  }

  // Text over a plot reads the same in every chart only through PlotLabel,
  // and a key sits above the plot only through the legend slot.
  const figureRef = useRef<ComponentRef<'figure'>>(null);
  const [stray, setStray] = useState<{ text: boolean; legend: boolean }>({
    text: false,
    legend: false,
  });
  useEffect(() => {
    const text = [...(plotRef.current?.querySelectorAll('text') ?? [])].some(
      element =>
        !element.closest(
          '.altertable-plot-label, .altertable-chart-axis-custom'
        )
    );
    const figure = figureRef.current;
    const legend = [...(figure?.parentElement?.children ?? [])].some(
      sibling =>
        sibling !== figure &&
        sibling.matches(
          '.altertable-chart-legend-container, .altertable-chart-legend, .altertable-color-legend'
        )
    );
    setStray(current =>
      current.text === text && current.legend === legend
        ? current
        : { text, legend }
    );
  }, [items, width, height, children]);
  useAuthoringWarning(
    ariaLabel,
    [
      stray.text &&
        'ChartFrame draws text with <PlotLabel> and <ChartAxis>, so labels stay readable over marks and match other charts.',
      stray.legend &&
        'Pass a legend to ChartFrame as `legend`, so it sits above the plot as on other charts.',
    ]
      .filter(Boolean)
      .join(' ') || undefined
  );

  const placeholder = loading || items.length === 0;
  // Drawn before the frame renders its defs, so the gradients the drawing
  // asks for are defined beside it.
  const fades = new Map<string, OngoingGradientProps>();
  function ongoingFill(color: string, toward: 'right' | 'up' = 'right') {
    const key = `${toward}\u0000${color}`;
    const fade = fades.get(key) ?? {
      id: `${hatchId}-ongoing-${fades.size}`,
      color,
      toward,
    };
    fades.set(key, fade);
    return `url(#${fade.id})`;
  }
  const drawing =
    size && !placeholder
      ? children({
          width,
          height,
          measure: size.measure,
          mark,
          inGroup: key => ({
            className: 'altertable-chart-group',
            'data-dim':
              (shownGroup !== null && key !== shownGroup) || undefined,
          }),
          missingFill: `url(#${hatchId})`,
          ongoingFill,
        })
      : null;
  return (
    <figure
      ref={figureRef}
      className={classNames('altertable-chart-frame-custom', className)}
      aria-label={ariaLabel}
      aria-busy={loading || undefined}
    >
      {legend && !placeholder && (
        // Pointing at a keyed entry only previews its marks, which every
        // reader also reaches on the plot.
        // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- see above
        <div
          ref={legendRef}
          className="altertable-chart-frame-custom-legend"
          onPointerOver={event =>
            setPointedGroup(
              (event.target as Element)
                .closest('[data-group]')
                ?.getAttribute('data-group') ?? null
            )
          }
          onPointerLeave={() => setPointedGroup(null)}
        >
          {legend}
        </div>
      )}
      <div ref={frameRef} className="altertable-chart-frame-custom-plot">
        {placeholder ? (
          <Placeholder
            loading={loading}
            empty={empty}
            shape={
              typeof shape === 'string' ? <FrameShape kind={shape} /> : shape
            }
          />
        ) : (
          size && (
            <ChartFrameContext value={context}>
              <ChartTooltip
                variant="chart"
                className="altertable-chart-samples"
                samples={{
                  at: event => sampleAt(event.target, '.altertable-chart-mark'),
                  element: index => sampleElement(plotRef.current, index),
                }}
                content={index => {
                  const item = items[index];
                  return item === undefined ? null : tooltip ? (
                    tooltip(item)
                  ) : (
                    <ChartFrameTooltipContent
                      item={item}
                      label={label}
                      reading={reading}
                    />
                  );
                }}
              >
                <svg
                  ref={plotRef}
                  className="altertable-chart-frame-custom-svg"
                  width={width}
                  height={height}
                >
                  <defs>
                    <MissingPattern id={hatchId} />
                    {[...fades.values()].map(fade => (
                      <OngoingGradient key={fade.id} {...fade} />
                    ))}
                  </defs>
                  {drawing}
                  {ringed !== null && (
                    <FocusRing plotRef={plotRef} index={ringed} />
                  )}
                </svg>
              </ChartTooltip>
            </ChartFrameContext>
          )
        )}
      </div>
      {itemMenu.node}
    </figure>
  );
}

const gridSteps: Partial<Record<string, readonly [number, number]>> = {
  ArrowRight: [0, 1],
  ArrowLeft: [0, -1],
  ArrowDown: [1, 0],
  ArrowUp: [-1, 0],
};

/** Where an arrow, Home, or End key moves from `index`, if anywhere: through the
 * items in order, or along a grid's row or column to its next item. */
function navigation<Row>(
  items: readonly Row[],
  cell: ((item: Row) => { row: number; column: number }) | undefined
) {
  const cells = cell ? items.map(cell) : [];
  const at = new Map(
    cells.map((cell, index) => [`${cell.row}:${cell.column}`, index])
  );
  const rows = cells.map(cell => cell.row);
  const columns = cells.map(cell => cell.column);
  const top = Math.min(...rows);
  const bottom = Math.max(...rows);
  const first = Math.min(...columns);
  const last = Math.max(...columns);
  function along(index: number, row: number, column: number) {
    const cell = cells[index];
    if (!cell) return undefined;
    let next = { row: cell.row + row, column: cell.column + column };
    while (
      next.row >= top &&
      next.row <= bottom &&
      next.column >= first &&
      next.column <= last
    ) {
      const found = at.get(`${next.row}:${next.column}`);
      if (found !== undefined) return found;
      next = { row: next.row + row, column: next.column + column };
    }
    return undefined;
  }
  return (index: number, key: string): number | undefined => {
    if (key === 'Home') return 0;
    if (key === 'End') return items.length - 1;
    if (cell) {
      const step = gridSteps[key];
      return step && along(index, step[0], step[1]);
    }
    if (key === 'ArrowRight' || key === 'ArrowDown')
      return Math.min(items.length - 1, index + 1);
    if (key === 'ArrowLeft' || key === 'ArrowUp') return Math.max(0, index - 1);
    return undefined;
  };
}

type ChartFrameTooltipContentProps<Row> = {
  item: Row;
  label: (item: Row) => string;
  reading: (item: Row) => string;
};

/** The default tooltip: the item's label over its reading, a line per value. */
function ChartFrameTooltipContent<Row>({
  item,
  label,
  reading,
}: ChartFrameTooltipContentProps<Row>) {
  return (
    <>
      <strong>{label(item)}</strong>
      {reading(item)
        .split('\n')
        .map((line, index) => (
          <span key={index}>{line}</span>
        ))}
    </>
  );
}

type Ring = {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
};

/** Space between a mark and its focus ring, in pixels. */
const ringGap = 3;

/** The box a focused mark and its ring take, in the plot's coordinates, with
 * the theme's chart radius, so a ring around any shape or group matches. */
function ringAround(element: Element, svg: ComponentRef<'svg'>): Ring {
  const box = element.getBoundingClientRect();
  const origin = svg.getBoundingClientRect();
  const radius =
    Number.parseFloat(
      getComputedStyle(svg).getPropertyValue('--atbl-internal-chart-bar-radius')
    ) || 4;
  const width = box.width + ringGap * 2;
  const height = box.height + ringGap * 2;
  return {
    x: box.left - origin.left - ringGap,
    y: box.top - origin.top - ringGap,
    width,
    height,
    radius: Math.min(radius + ringGap, width / 2, height / 2),
  };
}

type FocusRingProps = {
  plotRef: RefObject<ComponentRef<'svg'> | null>;
  index: number;
};

/** A ring over a halo of the surface, readable on any fill beside it. It is
 * measured after every render, so it follows its mark when the plot resizes. */
function FocusRing({ plotRef, index }: FocusRingProps) {
  const ringRef = useRef<ComponentRef<'g'>>(null);
  useLayoutEffect(() => {
    const svg = plotRef.current;
    const element = sampleElement(svg, index);
    if (!svg || !element || !ringRef.current) return;
    const ring = ringAround(element, svg);
    for (const rect of ringRef.current.children)
      for (const [name, value] of Object.entries({
        x: ring.x,
        y: ring.y,
        width: ring.width,
        height: ring.height,
        rx: ring.radius,
      }))
        rect.setAttribute(name, String(value));
  });
  return (
    <g ref={ringRef} className="altertable-chart-focus-ring" aria-hidden="true">
      <rect data-halo="" />
      <rect />
    </g>
  );
}

type OngoingGradientProps = {
  id: string;
  color: string;
  toward: 'right' | 'up';
};

/** Solid for most of the mark, then fading out where it has not ended. */
function OngoingGradient({ id, color, toward }: OngoingGradientProps) {
  return (
    <linearGradient
      id={id}
      {...(toward === 'right'
        ? { x1: 0, y1: 0, x2: 1, y2: 0 }
        : { x1: 0, y1: 1, x2: 0, y2: 0 })}
    >
      <stop offset="0" style={{ stopColor: color }} />
      <stop offset="0.55" style={{ stopColor: color }} />
      <stop offset="1" style={{ stopColor: color, stopOpacity: 0.12 }} />
    </linearGradient>
  );
}

type MissingPatternProps = { id: string };

/** Diagonal hatching, the fill every chart gives a place without data. */
function MissingPattern({ id }: MissingPatternProps) {
  return (
    <pattern
      id={id}
      width="6"
      height="6"
      patternUnits="userSpaceOnUse"
      patternTransform="rotate(45)"
    >
      <rect className="altertable-chart-missing-ground" width="6" height="6" />
      <line
        className="altertable-chart-missing-hatch"
        x1="0"
        x2="0"
        y1="0"
        y2="6"
      />
    </pattern>
  );
}

/** A row of bars, without values. */
const shapeSizes = [46, 72, 58, 88, 64, 40];

type FrameShapeProps = { kind: 'columns' | 'rows' | 'lines' | 'cells' };

/** Marks without values, in the layout the chart draws. */
function FrameShape({ kind }: FrameShapeProps) {
  return (
    <div className="altertable-chart-frame-custom-placeholder" data-kind={kind}>
      {kind === 'lines' ? (
        <PlotShape mark="line" />
      ) : kind === 'cells' ? (
        Array.from({ length: 28 }, (_, index) => (
          <span key={index} className="altertable-placeholder-shape" />
        ))
      ) : (
        shapeSizes.map((size, index) => (
          <span
            key={index}
            className="altertable-placeholder-shape"
            style={
              kind === 'rows' ? { width: `${size}%` } : { height: `${size}%` }
            }
          />
        ))
      )}
    </div>
  );
}

/** A scale an axis or a reference line can be drawn along. */
export type ChartAxisScale = LinearScale | BandScale<string> | TimeScale;
/** A value on a scale: a number on a linear scale, a band's key, or a date on
 * a time scale. */
export type ChartAxisValue<Scale extends ChartAxisScale> =
  Scale extends TimeScale
    ? Date
    : Scale extends BandScale<string>
      ? string
      : number;

export type ChartAxisProps<Scale extends ChartAxisScale = ChartAxisScale> = {
  /** The scale the axis labels: ticks for a linear scale, every band's key for
   * a band scale, and round dates for a time scale, such as days or months.
   * Labels that would overlap are skipped, so `tickCount` can stay as is. */
  scale: Scale;
  /** `bottom` labels horizontal positions; `left` labels vertical ones. */
  side: 'bottom' | 'left';
  /** Where the axis sits across: the y of a bottom axis, whose labels hang
   * below it, or the x of a left one, whose labels end a small gap left of
   * it. Leave room for them: about 20 pixels under a bottom axis, and the
   * widest label's `measure` plus 8 before a left one. */
  at: number;
  /** Formats a tick, a key, or a time scale's date. A date's default label
   * names what changed since the last tick, such as the month or the day. */
  format?: (value: ChartAxisValue<Scale>) => string;
  /** Draws gridlines from each tick this far across the plot, as its height
   * for a bottom axis or its width for a left one. */
  grid?: number;
};

/** The room a label on a left axis takes, with the gap to the next. */
const lineHeight = 18;

/** Labels a scale's ticks or bands along one side of a ChartFrame drawing. */
export function ChartAxis<Scale extends ChartAxisScale>({
  scale: axisScale,
  side,
  at,
  format: formatValue,
  grid,
}: ChartAxisProps<Scale>) {
  // Widened for the checks below; each kind of scale passes `format` the
  // value ChartAxisValue names for it.
  const scale: ChartAxisScale = axisScale;
  const format = formatValue as
    | ((value: number | string | Date) => string)
    | undefined;
  const frame = use(ChartFrameContext);
  if (!frame) throw new Error('ChartAxis is drawn inside a ChartFrame.');
  const band = 'bandwidth' in scale;
  const time = 'kind' in scale;
  // A time scale's ticks come labeled at the step that fits, as on Chart:
  // across, by the labels' widths; down, by their line height.
  const dates =
    'kind' in scale
      ? dateTicks(
          scale.domain,
          Math.abs(scale.range[1] - scale.range[0]),
          side === 'bottom' ? frame.measure : () => lineHeight
        )
      : undefined;
  const values: readonly (number | string)[] = band
    ? scale.keys
    : dates
      ? dates.map(tick => tick.position)
      : 'ticks' in scale
        ? scale.ticks
        : [];
  function position(value: number | string) {
    if (band) return scale(String(value)) + scale.bandwidth / 2;
    if (dates)
      return (
        scale.range[0] +
        Math.sign(scale.range[1] - scale.range[0]) * Number(value)
      );
    return (scale as LinearScale)(Number(value));
  }
  const labels = dates
    ? dates.map(tick => (format ? format(new Date(tick.time)) : tick.label))
    : values.map(value => (format ? format(value) : String(value)));
  // Labels that would touch skip evenly, so they never overlap.
  const room = band
    ? scale.step
    : Math.abs(position(values[1] ?? 0) - position(values[0] ?? 0)) || Infinity;
  const widest =
    side === 'bottom'
      ? Math.max(0, ...labels.map(label => frame.measure(label))) + 8
      : lineHeight;
  const every = Math.max(1, Math.ceil(widest / room));
  return (
    <g
      className="altertable-chart-axis-custom"
      data-side={side}
      aria-hidden="true"
    >
      {values.map((value, index) => {
        const offset = position(value);
        const shown = index % every === 0;
        return (
          <g key={`${value}`}>
            {grid !== undefined && !band && (!time || index % every === 0) && (
              <line
                className="altertable-chart-axis-custom-grid"
                {...(side === 'bottom'
                  ? { x1: offset, x2: offset, y1: at, y2: at - grid }
                  : { x1: at, x2: at + grid, y1: offset, y2: offset })}
              />
            )}
            {shown && (
              <text
                {...(side === 'bottom'
                  ? {
                      x: offset,
                      y: at + 6,
                      dominantBaseline: 'hanging',
                      textAnchor: 'middle',
                    }
                  : {
                      x: at - 8,
                      y: offset,
                      dominantBaseline: 'central',
                      textAnchor: 'end',
                    })}
              >
                {labels[index]}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}

export type ChartReferenceLineProps<
  Scale extends LinearScale | TimeScale = LinearScale | TimeScale,
> = {
  /** The scale `value` is on: a bottom scale draws a vertical line, a left
   * one a horizontal line, as with `<ChartAxis>`. */
  scale: Scale;
  side: 'bottom' | 'left';
  /** A number on a linear scale, or a date on a time scale. */
  value: ChartAxisValue<Scale>;
  /** Where the line starts and ends across, in either order: the plot's top
   * and bottom for a bottom scale, its left and right for a left one. */
  span: readonly [number, number];
  /** Names the line, such as "Target" or "Now": at the top of a vertical line,
   * on the side with room, or above the right end of a horizontal one. */
  label?: string;
};

/** A dashed line at a value, such as a target or the current time, drawn and
 * labeled as `Chart` draws its references. Values outside the scale draw
 * nothing. */
export function ChartReferenceLine<Scale extends LinearScale | TimeScale>({
  scale,
  side,
  value,
  span,
  label,
}: ChartReferenceLineProps<Scale>) {
  const position = (scale as (value: number) => number)(Number(value));
  const [low, high] = [
    Math.min(...scale.range),
    Math.max(...scale.range),
  ] as const;
  if (!Number.isFinite(position) || position < low || position > high)
    return null;
  const [start, end] = [Math.min(...span), Math.max(...span)];
  // A vertical line names itself at the top, on the side with more room; a
  // horizontal one at its right end, above the line.
  const roomRight = high - position > 80;
  return (
    <g className="altertable-chart-reference">
      {side === 'bottom' ? (
        <line x1={position} x2={position} y1={start} y2={end} />
      ) : (
        <line x1={start} x2={end} y1={position} y2={position} />
      )}
      {label &&
        (side === 'bottom' ? (
          <PlotLabel
            x={position + (roomRight ? 6 : -6)}
            y={start + referenceLabelInset}
            anchor={roomRight ? 'start' : 'end'}
            variant="note"
          >
            {label}
          </PlotLabel>
        ) : (
          <PlotLabel
            x={end - 8}
            y={position}
            anchor="end"
            placement="above"
            variant="note"
          >
            {label}
          </PlotLabel>
        ))}
    </g>
  );
}

const referenceLabelInset = 9;

export type ColorLegendProps = {
  scale: ColorScale;
  /** Formats the values at the legend's ends and midpoint, as every chart
   * formats its values. */
  valueFormat?: ChartValueFormat;
  /** Names what the colors measure, before the scale. */
  label?: ReactNode;
  /** Keys the hatching of marks without data, after the scale, such as
   * "No data". Pass it when a mark uses `missingFill`. */
  missing?: ReactNode;
  className?: string;
};

/** The colors a ColorScale draws, from its lowest to its highest value. */
export function ColorLegend({
  scale,
  valueFormat,
  label,
  missing,
  className,
}: ColorLegendProps) {
  const hatchId = useId();
  const format = formatterFor(valueFormat);
  const [low, high] = scale.domain;
  const stops = Array.from({ length: 9 }, (_, index) => {
    const value = low + ((high - low) * index) / 8;
    return `${scale(value)} ${(index / 8) * 100}%`;
  });
  const middle =
    scale.midpoint === undefined || high === low
      ? undefined
      : (scale.midpoint - low) / (high - low);
  // One line: the label, the lowest value, the ramp, the highest value. A
  // midpoint is a tick on the ramp, named in its title.
  return (
    <div className={classNames('altertable-color-legend', className)}>
      {label && <span className="altertable-color-legend-label">{label}</span>}
      <span className="altertable-color-legend-value">{format(low)}</span>
      <span
        className="altertable-color-legend-ramp"
        style={{
          background: `linear-gradient(to right, ${stops.join(', ')})`,
        }}
        aria-hidden="true"
      >
        {middle !== undefined && scale.midpoint !== undefined && (
          <span
            className="altertable-color-legend-midpoint"
            style={{ left: `${middle * 100}%` }}
            title={format(scale.midpoint)}
          />
        )}
      </span>
      <span className="altertable-color-legend-value">{format(high)}</span>
      {missing && (
        <span className="altertable-color-legend-missing">
          <svg aria-hidden="true" focusable="false">
            <MissingPattern id={hatchId} />
            <rect width="100%" height="100%" fill={`url(#${hatchId})`} />
          </svg>
          {missing}
        </span>
      )}
    </div>
  );
}
