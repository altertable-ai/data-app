import { useId, useMemo, type CSSProperties } from 'react';

import { areaPath, linePath, ringPath, type PathPoint } from './chart-paths.ts';
import { scaleBand } from './chart-scales.ts';
import { ChartFrame, type ChartFrameState } from './ChartFrame.tsx';
import { ChartLegend } from './ChartLegend.tsx';
import { fitText } from './fit-text.ts';
import { plotHeight } from './frame-size.ts';
import { linkAddress, imageAddress } from './plot-address.ts';
import {
  axisTicks,
  layOutPlot,
  type PlotAxis,
  type PlotBox,
  type PlotView,
} from './plot-layout.ts';
import { shareIn } from './plot-scale.ts';
import { PlotLabel } from './PlotLabel.tsx';
import type { VisualizationSpec } from './spec.ts';

type PlotSpec = Extract<VisualizationSpec, { type: 'plot' }>;
type PlotLayer = PlotView['layers'][number];
type PlotKey = NonNullable<PlotSpec['keys']>[number];
type KeyItem = NonNullable<PlotKey['items']>[number];
type Place = string | number | null | undefined;
type Text = string | null | undefined;
type Setting = number | null | undefined;

/** One mark's own settings, read from the columns the spec names. */
type PlotRow = {
  layer: string;
  label?: Text;
  reading?: Text;
  group?: Text;
  path?: Text;
  x?: Place;
  x2?: Place;
  y?: Place;
  y2?: Place;
  xOffset?: Setting;
  xSpan?: Setting;
  yOffset?: Setting;
  ySpan?: Setting;
  theta?: Setting;
  theta2?: Setting;
  radius?: Setting;
  radius2?: Setting;
  color?: Text;
  size?: Setting;
  opacity?: Setting;
  shape?: Text;
  dash?: Text;
  angle?: Setting;
  text?: Text;
  image?: Text;
  href?: Text;
};

type PlotProps<Row> = {
  spec: Extract<VisualizationSpec<Row>, { type: 'plot' }>;
  rows: readonly Row[];
  ariaLabel: string;
};

const defaultColor = 'var(--atbl-chart-1)';

/** Draws marks whose places and settings the rows already hold, in one view or
 * several. Built for specs translated from another chart grammar. */
export function Plot<Row>({ spec, rows, ariaLabel }: PlotProps<Row>) {
  const { views, keys, className } = spec;
  const { named, layers } = useMemo(() => readMarks(spec, rows), [spec, rows]);
  const clipId = useId();
  const firstMark = views[0]?.layers[0]?.mark;

  return (
    <ChartFrame
      className={className}
      ariaLabel={ariaLabel}
      rows={named}
      label={row => row.label ?? ''}
      reading={row => row.reading ?? ''}
      group={row => row.group ?? ''}
      itemActions={
        named.some(row => linkAddress(row.href))
          ? row => {
              const href = linkAddress(row.href);
              return href
                ? [{ id: 'open-link', label: 'Open link', href, newTab: true }]
                : [];
            }
          : undefined
      }
      shape={firstMark === 'line' || firstMark === 'area' ? 'lines' : 'columns'}
      height={width =>
        width ? layOutPlot(views, width).height : plotHeight(width)
      }
      legend={
        keys?.length ? (
          <div className="altertable-plot-keys">
            {keys.map((key, index) => (
              <Key key={index} entry={key} mark={firstMark} />
            ))}
          </div>
        ) : undefined
      }
    >
      {frame =>
        layOutPlot(views, frame.width, frame.measure).boxes.map(
          (box, index) => (
            <View
              key={index}
              box={box}
              layers={layers}
              frame={frame}
              clipId={`${clipId}-${index}`}
            />
          )
        )
      }
    </ChartFrame>
  );
}

/** Every mark by its layer, and those with a name to read. */
function readMarks<Row>(
  {
    type: _type,
    views: _views,
    keys: _keys,
    className: _className,
    ...columns
  }: PlotProps<Row>['spec'],
  rows: readonly Row[]
) {
  const layers = new Map<string, PlotRow[]>();
  const named: PlotRow[] = [];
  for (const row of rows) {
    // The spec's checked columns hold the cells these settings expect.
    const mark = Object.fromEntries(
      Object.entries(columns).map(([name, column]) => [
        name,
        row[column as keyof Row],
      ])
    ) as PlotRow & Record<string, unknown>;
    const layer = layers.get(mark.layer);
    if (layer) layer.push(mark);
    else layers.set(mark.layer, [mark]);
    if (mark.label) named.push(mark);
  }
  return { named, layers };
}

// Keys --------------------------------------------------------------------

type KeyProps = { entry: PlotKey; mark: string | undefined };

function Key({ entry, mark }: KeyProps) {
  const { label, ramp, items } = entry;
  if (ramp)
    return (
      <div className="altertable-color-legend">
        {label && (
          <span className="altertable-color-legend-label">{label}</span>
        )}
        <span>{ramp.low}</span>
        <span
          className="altertable-color-legend-ramp"
          style={{
            background: `linear-gradient(to right, ${ramp.colors.join(', ')})`,
          }}
          aria-hidden="true"
        />
        <span>{ramp.high}</span>
      </div>
    );
  return (
    <div className="altertable-plot-key">
      {label && <span className="altertable-plot-key-label">{label}</span>}
      <ChartLegend aria-label={label ?? 'Chart legend'}>
        {items?.map((item, index) => (
          <ChartLegend.Item key={index} group={item.group}>
            <KeyMarker item={item} mark={mark} />
            <ChartLegend.Label>{item.label || '(blank)'}</ChartLegend.Label>
          </ChartLegend.Item>
        ))}
      </ChartLegend>
    </div>
  );
}

type KeyMarkerProps = { item: KeyItem; mark: string | undefined };

function KeyMarker({ item, mark }: KeyMarkerProps) {
  const { shape, size, dash, opacity } = item;
  const color =
    item.color ?? (mark === undefined ? defaultColor : 'var(--atbl-muted)');
  if ([shape, size, dash, opacity].every(setting => setting === undefined))
    return (
      <ChartLegend.Marker
        kind={
          mark === 'line' || mark === 'trail'
            ? 'line'
            : mark === 'point'
              ? 'point'
              : 'square'
        }
        color={color}
      />
    );
  if (dash !== undefined)
    return (
      <svg
        className="altertable-chart-legend-marker"
        viewBox="0 0 28 12"
        style={{ width: 28, height: 12 }}
        aria-hidden="true"
      >
        <path
          d="M1 6H27"
          style={{ stroke: color }}
          strokeWidth={size ?? 2}
          strokeDasharray={dash || undefined}
        />
      </svg>
    );
  const radius = size ?? 4.5;
  const extent = Math.max(12, radius * 2 + 2);
  return (
    <svg
      className="altertable-chart-legend-marker"
      viewBox={`${-extent / 2} ${-extent / 2} ${extent} ${extent}`}
      style={{ width: extent, height: extent }}
      aria-hidden="true"
    >
      <path
        d={shapePath(shape, radius)}
        style={{ fill: color, opacity: opacity ?? 1 }}
      />
    </svg>
  );
}

// Views -------------------------------------------------------------------

/** Where values land along one side of a view, in pixels. */
type Placer = {
  axis: PlotAxis;
  range: readonly [number, number];
  /** A value's middle, or the start and end of its category's band. */
  at: (value: string | number) => number;
  band: ((value: string) => readonly [number, number] | undefined) | undefined;
};

function placerOf(
  axis: PlotAxis | undefined,
  range: readonly [number, number],
  { tight, wide }: { tight: boolean; wide: number }
): Placer | undefined {
  if (!axis) return undefined;
  if (axis.scale === 'band') {
    const scale = scaleBand({
      keys: axis.domain,
      range: [Math.min(...range), Math.max(...range)],
      padding: tight ? 0.06 : 0.2,
    });
    const width = Math.min(scale.bandwidth, wide);
    const inset = (scale.bandwidth - width) / 2;
    function band(value: string) {
      const start = scale(value);
      return Number.isFinite(start)
        ? ([start + inset, start + inset + width] as const)
        : undefined;
    }
    return {
      axis,
      range,
      band,
      at: value => scale(String(value)) + scale.bandwidth / 2,
    };
  }
  const share = shareIn(axis, axis.domain);
  return {
    axis,
    range,
    band: undefined,
    at: value => range[0] + share(Number(value)) * (range[1] - range[0]),
  };
}

type ViewProps = {
  box: PlotBox;
  layers: ReadonlyMap<string, readonly PlotRow[]>;
  frame: ChartFrameState<PlotRow>;
  clipId: string;
};

function View({ box, layers, frame, clipId }: ViewProps) {
  const { view, left, top, width, height } = box;
  const bars = view.layers.some(layer => layer.mark === 'bar');
  const grid = bars && isBand(view.x) && isBand(view.y);
  const bands = { tight: grid, wide: grid ? Infinity : 72 };
  // Dates start and end at a mark, so points there need room to show whole.
  const inset =
    view.x?.scale === 'time' &&
    view.layers.some(layer => layer.mark === 'point')
      ? 10
      : 0;
  const [x, y, yEnd] = [
    placerOf(view.x, [left + inset, left + width - inset], bands),
    placerOf(view.y, [top + height, top], bands),
    placerOf(view.yEnd, [top + height, top], bands),
  ];
  return (
    <g>
      <clipPath id={clipId}>
        <rect x={left - 1} y={top - 1} width={width + 2} height={height + 2} />
      </clipPath>
      {view.title && (
        <g className="altertable-chart-axis-custom altertable-plot-title">
          <text x={box.outerLeft} y={box.outerTop + 12}>
            {fitText(view.title, box.outerRight - box.outerLeft, frame.measure)}
          </text>
        </g>
      )}
      {y && !y.axis.hidden && (
        <Axis placer={y} side="left" box={box} frame={frame} />
      )}
      {yEnd && !yEnd.axis.hidden && (
        <Axis placer={yEnd} side="right" box={box} frame={frame} />
      )}
      {x && !x.axis.hidden && (
        <Axis placer={x} side="bottom" box={box} frame={frame} />
      )}
      {view.layers.map(layer => (
        <Layer
          key={layer.id}
          layer={layer}
          rows={layers.get(layer.id) ?? []}
          x={x}
          y={layer.axis === 'end' ? yEnd : y}
          box={box}
          frame={frame}
          clipId={clipId}
        />
      ))}
    </g>
  );
}

function isBand(axis: PlotAxis | undefined) {
  return axis?.scale === 'band';
}

type AxisProps = {
  placer: Placer;
  side: 'left' | 'right' | 'bottom';
  box: PlotBox;
  frame: ChartFrameState<PlotRow>;
};

function Axis({ placer, side, box, frame }: AxisProps) {
  const { axis, at, range } = placer;
  const { left, top, width, height } = box;
  const [right, bottom] = [left + width, top + height];
  const { measure } = frame;
  const across = side === 'bottom';
  const ticks = axisTicks(axis, Math.abs(range[1] - range[0]), across, measure);
  const room = across ? 8 : 0;
  // Labels keep their distance; categories skip evenly, so none looks lost.
  let shown: { value: string | number; label: string }[] = [];
  if (axis.scale === 'band') {
    const step =
      Math.abs(range[1] - range[0]) / Math.max(1, axis.domain.length);
    const widest = across
      ? Math.max(0, ...ticks.map(tick => measure(tick.label))) + 8
      : 14;
    const every = Math.max(1, Math.ceil(widest / step));
    // Two or three wide names read better cut short than dropped.
    shown =
      across && every > 1 && step > 56
        ? ticks.map(tick => ({
            ...tick,
            label: fitText(tick.label, step - 8, measure),
          }))
        : ticks.filter((_, index) => index % every === 0);
  } else {
    // From the start of the axis: the left, or the bottom.
    const placeOf = across ? at : (value: string | number) => -at(value);
    let edge = -Infinity;
    for (const tick of ticks.toSorted(
      (a, b) => placeOf(a.value) - placeOf(b.value)
    )) {
      const place = placeOf(tick.value);
      const half = across ? measure(tick.label) / 2 : 8;
      if (place - half < edge) continue;
      shown.push(tick);
      edge = place + half + room;
    }
  }
  return (
    <g
      className="altertable-chart-axis-custom"
      data-side={side}
      aria-hidden="true"
    >
      {axis.scale !== 'band' &&
        side !== 'right' &&
        ticks.map(({ value }) => {
          const place = at(value);
          return (
            <line
              key={value}
              className="altertable-chart-axis-custom-grid"
              {...(across
                ? { x1: place, x2: place, y1: top, y2: bottom }
                : { x1: left, x2: right, y1: place, y2: place })}
            />
          );
        })}
      {shown.map(({ value, label }) => {
        const place = at(value);
        if (across) {
          // Labels at the page's edges move in rather than being cut.
          const half = measure(label) / 2;
          return (
            <text
              key={value}
              x={Math.min(Math.max(place, half), frame.width - half)}
              y={bottom + 7}
              dominantBaseline="hanging"
              textAnchor="middle"
            >
              {label}
            </text>
          );
        }
        return (
          <text
            key={value}
            x={side === 'left' ? left - 8 : right + 8}
            y={place}
            dominantBaseline="central"
            textAnchor={side === 'left' ? 'end' : 'start'}
          >
            {fitText(
              label,
              side === 'left'
                ? left - box.outerLeft - 8
                : box.outerRight - right - 8,
              measure
            )}
          </text>
        );
      })}
      {axis.label && (
        <text
          {...(across
            ? {
                x: left + width / 2,
                y: bottom + (axis.hidden ? 7 : 26),
                textAnchor: 'middle' as const,
              }
            : {
                x: side === 'left' ? box.outerLeft : box.outerRight,
                y: top - 22,
                textAnchor:
                  side === 'left' ? ('start' as const) : ('end' as const),
              })}
          dominantBaseline="hanging"
        >
          {fitText(
            axis.label,
            across
              ? width
              : (box.outerRight - box.outerLeft) / (box.view.yEnd ? 2 : 1) - 8,
            measure
          )}
        </text>
      )}
    </g>
  );
}

// Layers ------------------------------------------------------------------

type LayerProps = {
  layer: PlotLayer;
  rows: readonly PlotRow[];
  x: Placer | undefined;
  y: Placer | undefined;
  box: PlotBox;
  frame: ChartFrameState<PlotRow>;
  clipId: string;
};

function Layer(props: LayerProps) {
  const { layer, rows, frame, clipId } = props;
  if (layer.mark === 'line' || layer.mark === 'area' || layer.mark === 'trail')
    return <Paths {...props} />;
  const clips = layer.mark === 'bar' || layer.mark === 'rule';
  return (
    <g clipPath={clips ? `url(#${clipId})` : undefined}>
      {rows.map((row, index) => {
        const drawn = drawMark(row, props);
        if (!drawn) return null;
        return row.label ? (
          <g key={index} {...frame.mark(row)}>
            {drawn}
          </g>
        ) : (
          <g key={index} className="altertable-plot-guide">
            {drawn}
          </g>
        );
      })}
    </g>
  );
}

/** Where a row sits along one side: a point, or the span it covers. */
function spanOf(row: PlotRow, name: 'x' | 'y', placer: Placer | undefined) {
  const [value, second] = [row[name], row[`${name}2`]];
  if (!placer || !isSet(value)) return undefined;
  if (placer.band) {
    const own = placer.band(String(value));
    const last = isSet(second) ? placer.band(String(second)) : own;
    if (!own || !last) return undefined;
    const [start, end] = [Math.min(own[0], last[0]), Math.max(own[1], last[1])];
    const offset = row[`${name}Offset`];
    if (!isSet(offset)) return [start, end] as const;
    const from = start + offset * (end - start);
    return [from, from + (row[`${name}Span`] ?? 0) * (end - start)] as const;
  }
  const start = placer.at(value);
  const end = isSet(second) ? placer.at(second) : start;
  return [Math.min(start, end), Math.max(start, end)] as const;
}

/** A value outside the axis draws nothing; the clip cuts ranges that cross it. */
function isInside(place: number, placer: Placer | undefined) {
  if (!placer) return true;
  const [low, high] = [Math.min(...placer.range), Math.max(...placer.range)];
  return place >= low - 0.5 && place <= high + 0.5;
}

function drawMark(row: PlotRow, { layer, x, y, box, frame }: LayerProps) {
  const { left, top, width, height } = box;
  const color = row.color ?? defaultColor;
  const opacity = row.opacity ?? undefined;
  if (isSet(row.theta)) return drawArc(row, layer, box);
  const [spanX, spanY] = [spanOf(row, 'x', x), spanOf(row, 'y', y)];
  if ((x && isSet(row.x) && !spanX) || (y && isSet(row.y) && !spanY))
    return undefined;
  const [x1, x2] = spanX ?? [left, left + width];
  const [y1, y2] = spanY ?? [top, top + height];
  const [middleX, middleY] = [(x1 + x2) / 2, (y1 + y2) / 2];
  const inside = isInside(middleX, x) && isInside(middleY, y);
  const turned = row.angle
    ? `rotate(${row.angle} ${middleX} ${middleY})`
    : undefined;

  switch (layer.mark) {
    case 'bar': {
      // Neighbors on a continuous axis touch, so each gives up half a pixel.
      const gapX = x && !x.band && x2 - x1 > 3 ? 0.5 : 0;
      const gapY = y && !y.band && y2 - y1 > 3 ? 0.5 : 0;
      const [w, h] = [x2 - x1 - gapX * 2, y2 - y1 - gapY * 2];
      return (
        <rect
          x={x1 + gapX}
          y={y1 + gapY}
          width={Math.max(w, spanX ? 1 : 0)}
          height={Math.max(h, spanY ? 1 : 0)}
          rx={Math.min(2, Math.max(0, w) / 2, Math.max(0, h) / 2)}
          style={{ fill: color, opacity }}
        />
      );
    }
    case 'point': {
      if (!inside) return undefined;
      const radius = row.size ?? 4.5;
      return (
        <g
          transform={`translate(${middleX} ${middleY}) rotate(${row.angle ?? 0})`}
        >
          <circle r={Math.max(9, radius)} fill="transparent" />
          <path
            d={shapePath(row.shape, radius)}
            style={{
              fill: `color-mix(in oklab, ${color} 45%, transparent)`,
              stroke: color,
              strokeWidth: 1.5,
              opacity,
            }}
          />
        </g>
      );
    }
    case 'rule':
    case 'tick': {
      const line = lineOf(row, layer, { x, y, x1, x2, y1, y2 });
      const reference =
        !row.label && layer.mark === 'rule' && !isSet(row.x2) && !isSet(row.y2);
      const horizontal = line.y1 === line.y2;
      if (reference)
        return (
          <>
            <g className="altertable-chart-reference">
              <line
                {...line}
                style={row.color ? { stroke: color } : undefined}
              />
            </g>
            {row.text && (
              <PlotLabel
                x={horizontal ? line.x2 - 8 : line.x1 + 6}
                y={horizontal ? line.y1 : top + 9}
                anchor={horizontal ? 'end' : 'start'}
                placement={horizontal ? 'above' : 'center'}
                variant="note"
              >
                {row.text}
              </PlotLabel>
            )}
          </>
        );
      return (
        <>
          {row.label && (
            <line {...line} stroke="transparent" strokeWidth={12} />
          )}
          <line
            {...line}
            transform={turned}
            style={{
              stroke: row.color ?? 'var(--atbl-muted)',
              strokeWidth: row.size ?? (layer.mark === 'tick' ? 2 : 1.5),
              strokeDasharray: row.dash || undefined,
              opacity,
            }}
          />
        </>
      );
    }
    case 'text':
      if (!row.text || !inside) return undefined;
      return (
        <g
          transform={turned}
          style={
            {
              opacity,
              ...(row.size && {
                '--atbl-internal-plot-label-size': `${row.size}px`,
              }),
            } as CSSProperties
          }
        >
          {row.label && (
            <rect
              x={middleX - frame.measure(row.text, 'value') / 2}
              y={middleY - 10}
              width={frame.measure(row.text, 'value')}
              height={20}
              fill="transparent"
            />
          )}
          <PlotLabel
            x={
              middleX + (layer.anchor ? { start: 6, end: -6 }[layer.anchor] : 0)
            }
            y={middleY}
            anchor={layer.anchor}
            placement={layer.placement}
            color={row.color ?? undefined}
          >
            {row.text}
          </PlotLabel>
        </g>
      );
    case 'image': {
      const href = imageAddress(row.image);
      if (!href || !inside) return undefined;
      const extent = row.size ? row.size * 2 : 28;
      return (
        <image
          href={href}
          x={middleX - extent / 2}
          y={middleY - extent / 2}
          width={extent}
          height={extent}
          transform={turned}
          opacity={opacity}
        />
      );
    }
    default:
      return undefined;
  }
}

function isSet(value: Place): value is string | number {
  return value !== undefined && value !== null;
}

/** A rule spans its range or the plot; a tick crosses its category's band. */
function lineOf(
  row: PlotRow,
  layer: PlotLayer,
  place: {
    x: Placer | undefined;
    y: Placer | undefined;
    x1: number;
    x2: number;
    y1: number;
    y2: number;
  }
) {
  const { x1, x2, y1, y2 } = place;
  const [middleX, middleY] = [(x1 + x2) / 2, (y1 + y2) / 2];
  const [hasX, hasY] = [isSet(row.x), isSet(row.y)];
  const across = { x1, x2, y1: middleY, y2: middleY };
  const up = { x1: middleX, x2: middleX, y1, y2 };
  if (layer.mark === 'rule') {
    if (isSet(row.x2)) return across;
    if (isSet(row.y2)) return up;
    if (!hasX) return across;
    if (!hasY) return up;
  }
  // Marks a value on one axis, so it crosses its category's band on the other.
  const [line, name, middle] =
    layer.orient === 'horizontal'
      ? ([up, 'y', middleY] as const)
      : ([across, 'x', middleX] as const);
  return isSet(row[name]) && place[name]?.band
    ? line
    : { ...line, [`${name}1`]: middle - 9, [`${name}2`]: middle + 9 };
}

/** The angle of a share of the circle, which starts at its top. */
function turn(share: number) {
  return (share * 2 - 0.5) * Math.PI;
}

function drawArc(row: PlotRow, layer: PlotLayer, box: PlotBox) {
  const { left, top, width, height } = box;
  const [centerX, centerY] = [left + width / 2, top + height / 2];
  const reach = Math.min(width, height) / 2;
  const [start, end] = [row.theta ?? 0, row.theta2 ?? 1];
  const [inner, outer] = [
    reach * (row.radius ?? 0),
    reach * (row.radius2 ?? 1),
  ];
  const color = row.color ?? defaultColor;
  if (layer.mark !== 'arc') {
    const angle = turn((start + end) / 2);
    const radius = row.radius2 === 1 && !row.radius ? reach * 0.68 : outer;
    const [x, y] = [
      centerX + radius * Math.cos(angle),
      centerY + radius * Math.sin(angle),
    ];
    return layer.mark === 'text' && row.text ? (
      <PlotLabel x={x} y={y} color={row.color ?? undefined}>
        {row.text}
      </PlotLabel>
    ) : (
      <circle cx={x} cy={y} r={row.size ?? 4.5} style={{ fill: color }} />
    );
  }
  if (end <= start) return undefined;
  return (
    <path
      className="altertable-plot-arc"
      d={ringPath([centerX, centerY], inner, outer, turn(start), turn(end))}
      style={{ fill: color, opacity: row.opacity ?? undefined }}
    />
  );
}

// Lines and areas ---------------------------------------------------------

function Paths(props: LayerProps) {
  const { layer, rows, x, y, frame, clipId } = props;
  const paths = new Map<string, PlotRow[]>();
  for (const row of rows) {
    const key = row.path ?? '';
    const path = paths.get(key);
    if (path) path.push(row);
    else paths.set(key, [row]);
  }
  const sideways = layer.orient === 'horizontal';
  // Curves run left to right, so sideways ones are drawn mirrored.
  const mirror = sideways ? 'matrix(0 1 1 0 0 0)' : undefined;
  const [first, second] = sideways
    ? (['y', 'x'] as const)
    : (['x', 'y'] as const);
  const [along, across] = sideways ? [y, x] : [x, y];
  if (!along || !across) return null;

  function pointOf(row: PlotRow, end: 'x' | 'y' | 'x2' | 'y2'): PathPoint {
    const [start, value] = [row[first], row[end]];
    return [
      along && isSet(start) ? along.at(start) : NaN,
      across && isSet(value) ? across.at(value) : NaN,
    ];
  }

  return (
    <g>
      <g className="altertable-plot-guide" clipPath={`url(#${clipId})`}>
        {[...paths].map(([key, path]) => {
          const [start] = path;
          const color = path.find(row => row.color)?.color ?? defaultColor;
          const tops = path.map(row => pointOf(row, second));
          const style = {
            stroke: color,
            strokeWidth: start?.size ?? 2,
            strokeDasharray: start?.dash || undefined,
            opacity: start?.opacity ?? undefined,
          };
          return (
            <g
              key={key}
              {...frame.inGroup(start?.group ?? '')}
              transform={mirror}
            >
              {layer.mark === 'area' ? (
                <Area
                  rows={path}
                  tops={tops}
                  bases={path.map(row => pointOf(row, `${second}2`))}
                  color={color}
                />
              ) : layer.mark === 'trail' ? (
                <path
                  d={trailPath(
                    tops,
                    path.map(row => (row.size ?? 2) / 2)
                  )}
                  style={{ fill: color, opacity: style.opacity }}
                />
              ) : (
                <path
                  className="altertable-plot-line"
                  d={curve(tops)}
                  style={style}
                />
              )}
            </g>
          );
        })}
      </g>
      {rows.map((row, index) => {
        const [a, b] = pointOf(row, second);
        if (!row.label || !Number.isFinite(a) || !Number.isFinite(b))
          return null;
        const [cx, cy] = sideways ? [b, a] : [a, b];
        if (!isInside(cx, x) || !isInside(cy, y)) return null;
        // An area is read anywhere below its line, down to its base.
        const base =
          layer.mark === 'area' ? pointOf(row, `${second}2`)[1] : NaN;
        return (
          <g key={index} {...frame.mark(row)}>
            <circle cx={cx} cy={cy} r={9} fill="transparent" />
            {Number.isFinite(base) && Math.abs(base - b) > 9 && (
              <rect
                x={a - 5}
                y={Math.min(base, b)}
                width={10}
                height={Math.abs(base - b)}
                transform={mirror}
                fill="transparent"
              />
            )}
            <circle
              className="altertable-plot-stop"
              cx={cx}
              cy={cy}
              r={4.5}
              style={{ fill: row.color ?? defaultColor }}
            />
          </g>
        );
      })}
    </g>
  );
}

type AreaProps = {
  rows: readonly PlotRow[];
  tops: readonly PathPoint[];
  bases: readonly PathPoint[];
  color: string;
};

function Area({ rows, tops, bases, color }: AreaProps) {
  const opacity = rows.find(row => typeof row.opacity === 'number')?.opacity;
  return (
    <>
      <path
        d={areaPath(tops, bases)}
        style={{ fill: color, opacity: opacity ?? 0.35 }}
      />
      {opacity === undefined && (
        <path
          className="altertable-plot-line"
          d={curve(tops)}
          style={{ stroke: color, strokeWidth: 1.5 }}
        />
      )}
    </>
  );
}

/** A curve where the points run one way, or straight lines where they turn back. */
function curve(points: readonly PathPoint[]) {
  const drawn = points.filter(
    ([a, b]) => Number.isFinite(a) && Number.isFinite(b)
  );
  const forward = drawn.every(
    (point, index) => index === 0 || point[0] >= (drawn[index - 1]?.[0] ?? 0)
  );
  if (forward) return linePath(points);
  let path = '';
  let joined = false;
  for (const [a, b] of points) {
    const finite = Number.isFinite(a) && Number.isFinite(b);
    if (finite) path += `${joined ? 'L' : 'M'}${a},${b}`;
    joined = finite;
  }
  return path;
}

/** A line whose width follows each point: a disc at each, joined by bands. */
function trailPath(points: readonly PathPoint[], radii: readonly number[]) {
  let path = '';
  for (const [index, [x, y]] of points.entries()) {
    const radius = radii[index] ?? 1;
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    path += disc(radius, x, y);
    const next = points[index + 1];
    if (!next || !Number.isFinite(next[0]) || !Number.isFinite(next[1]))
      continue;
    const [endX, endY] = next;
    const length = Math.hypot(endX - x, endY - y) || 1;
    const [normalX, normalY] = [-(endY - y) / length, (endX - x) / length];
    const last = radii[index + 1] ?? 1;
    // Wound as the discs are, so overlaps stay filled.
    path += `M${x - normalX * radius},${y - normalY * radius}L${endX - normalX * last},${endY - normalY * last}L${endX + normalX * last},${endY + normalY * last}L${x + normalX * radius},${y + normalY * radius}Z`;
  }
  return path;
}

function disc(radius: number, x = 0, y = 0) {
  return `M${x - radius},${y}a${radius},${radius} 0 1 1 ${radius * 2},0a${radius},${radius} 0 1 1 ${-radius * 2},0Z`;
}

/** Corners for a radius of 1, as large to the eye as a circle. */
const shapeCorners = new Map([
  ['square', '-.886,-.886 .886,-.886 .886,.886 -.886,.886'],
  [
    'cross',
    '-1.2,-.4 -.4,-.4 -.4,-1.2 .4,-1.2 .4,-.4 1.2,-.4 1.2,.4 .4,.4 .4,1.2 -.4,1.2 -.4,.4 -1.2,.4',
  ],
  ['diamond', '0,-1.25 1.25,0 0,1.25 -1.25,0'],
  ['triangle-up', '0,-1.3 1.235,.975 -1.235,.975'],
  ['triangle-right', '1.3,0 -.975,1.235 -.975,-1.235'],
  ['triangle-down', '0,1.3 -1.235,-.975 1.235,-.975'],
  ['triangle-left', '-1.3,0 .975,-1.235 .975,1.235'],
]);

/** A shape around the origin: a circle unless another is named. */
function shapePath(shape: string | null | undefined, radius: number) {
  const corners = shapeCorners.get(shape ?? '');
  if (!corners) return disc(radius);
  const points = corners.replace(/[-.\d]+/g, value =>
    String(Number(value) * radius)
  );
  return `M${points.replaceAll(' ', 'L')}Z`;
}
