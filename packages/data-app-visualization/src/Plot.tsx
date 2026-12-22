import { useId, useMemo, type CSSProperties } from 'react';

import { dateTicks } from './chart-model.ts';
import { areaPath, linePath, type PathPoint } from './chart-paths.ts';
import { scaleBand } from './chart-scales.ts';
import { ChartFrame, type ChartFrameState } from './ChartFrame.tsx';
import { ChartLegend } from './ChartLegend.tsx';
import { plotHeight } from './frame-size.ts';
import { linkAddress, imageAddress } from './plot-address.ts';
import { layOutPlot, type PlotBox } from './plot-layout.ts';
import { shareIn } from './plot-scale.ts';
import { PlotLabel } from './PlotLabel.tsx';
import type { VisualizationSpec } from './spec.ts';

type PlotSpec = Extract<VisualizationSpec, { type: 'plot' }>;
export type PlotView = PlotSpec['views'][number];
export type PlotAxis = NonNullable<PlotView['x']>;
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

const columns = [
  'layer',
  'label',
  'reading',
  'group',
  'path',
  'x',
  'x2',
  'y',
  'y2',
  'xOffset',
  'xSpan',
  'yOffset',
  'ySpan',
  'theta',
  'theta2',
  'radius',
  'radius2',
  'color',
  'size',
  'opacity',
  'shape',
  'dash',
  'angle',
  'text',
  'image',
  'href',
] as const;

type PlotProps<Row> = {
  spec: { views: readonly PlotView[]; keys?: readonly PlotKey[] | undefined };
  fields: Partial<Record<(typeof columns)[number], PropertyKey | undefined>>;
  rows: readonly Row[];
  ariaLabel: string;
};

const defaultColor = 'var(--atbl-chart-1)';

/** Draws marks whose places and settings the rows already hold, in one view or
 * several. Built for specs translated from another chart grammar. */
export function Plot<Row>({ spec, fields, rows, ariaLabel }: PlotProps<Row>) {
  const { views, keys } = spec;
  const { named, layers } = useMemo(() => {
    const layers = new Map<string, PlotRow[]>();
    const named: PlotRow[] = [];
    for (const row of rows) {
      // The spec's checked columns hold the cells these settings expect.
      const mark = {} as PlotRow & Record<string, unknown>;
      for (const column of columns) {
        const field = fields[column];
        if (field !== undefined)
          mark[column] = row[field as keyof Row] as never;
      }
      const layer = layers.get(mark.layer);
      if (layer) layer.push(mark);
      else layers.set(mark.layer, [mark]);
      if (mark.label) named.push(mark);
    }
    return { named, layers };
  }, [rows, fields]);
  const clipId = useId();
  const firstMark = views[0]?.layers[0]?.mark;

  return (
    <ChartFrame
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
  if (
    shape === undefined &&
    size === undefined &&
    dash === undefined &&
    opacity === undefined
  )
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
      keys: axis.domain.map(String),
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
  const [first = 0, last = 1] = axis.domain.map(Number);
  const share = shareIn(axis as Parameters<typeof shareIn>[0], [first, last]);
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
  const rightLabels = box.outerRight;
  return (
    <g>
      <clipPath id={clipId}>
        <rect x={left - 1} y={top - 1} width={width + 2} height={height + 2} />
      </clipPath>
      {view.title && (
        <g className="altertable-chart-axis-custom altertable-plot-title">
          <text x={box.outerLeft} y={box.outerTop + 12}>
            {fitText(view.title, rightLabels - box.outerLeft, frame.measure)}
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
    let edge = -Infinity;
    for (const tick of ticks.toSorted((a, b) => {
      const order = at(a.value) - at(b.value);
      return across ? order : -order;
    })) {
      const place = across ? at(tick.value) : -at(tick.value);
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

/** The values an axis labels, with round dates for times without their own. */
export function axisTicks(
  axis: PlotAxis,
  length: number,
  across: boolean,
  measure: (text: string) => number
): readonly { value: string | number; label: string }[] {
  if (axis.ticks) return axis.ticks;
  if (axis.scale === 'band')
    return axis.domain.map(key => ({
      value: String(key),
      label: String(key) || '(blank)',
    }));
  if (axis.scale !== 'time') return [];
  const times = axis.domain.map(Number);
  return dateTicks(
    [Math.min(...times), Math.max(...times)],
    length,
    across ? measure : () => 18
  ).map(({ time, label }) => ({ value: time, label }));
}

/** The longest start of `text` that fits, ending in an ellipsis when cut. */
function fitText(
  text: string,
  width: number,
  measure: (text: string) => number
) {
  if (measure(text) <= width) return text;
  let end = text.length;
  while (end > 1 && measure(`${text.slice(0, end)}…`) > width) end -= 1;
  return `${text.slice(0, end).trimEnd()}…`;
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
  if (!placer || value === undefined || value === null) return undefined;
  if (placer.band) {
    const own = placer.band(String(value));
    const last =
      second === undefined || second === null
        ? own
        : placer.band(String(second));
    if (!own || !last) return undefined;
    const [start, end] = [Math.min(own[0], last[0]), Math.max(own[1], last[1])];
    const offset = row[`${name}Offset`];
    if (offset === undefined || offset === null) return [start, end] as const;
    const from = start + offset * (end - start);
    return [from, from + (row[`${name}Span`] ?? 0) * (end - start)] as const;
  }
  const start = placer.at(value);
  const end =
    second === undefined || second === null ? start : placer.at(second);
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
  if (row.theta !== undefined && row.theta !== null)
    return drawArc(row, layer, box);
  const [spanX, spanY] = [spanOf(row, 'x', x), spanOf(row, 'y', y)];
  if ((x && layerUses(row.x) && !spanX) || (y && layerUses(row.y) && !spanY))
    return undefined;
  const [x1, x2] = spanX ?? [left, left + width];
  const [y1, y2] = spanY ?? [top, top + height];
  const [middleX, middleY] = [(x1 + x2) / 2, (y1 + y2) / 2];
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
      if (!isInside(middleX, x) || !isInside(middleY, y)) return undefined;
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
        !row.label &&
        layer.mark === 'rule' &&
        !layerUses(row.x2) &&
        !layerUses(row.y2);
      const [horizontal, end] = [line.y1 === line.y2, line.x2];
      if (reference)
        return (
          <>
            <g className="altertable-chart-reference">
              <line
                {...line}
                style={row.color ? { stroke: color } : undefined}
              />
            </g>
            {row.text &&
              (horizontal ? (
                <PlotLabel
                  x={end - 8}
                  y={line.y1}
                  anchor="end"
                  placement="above"
                  variant="note"
                >
                  {row.text}
                </PlotLabel>
              ) : (
                <PlotLabel
                  x={line.x1 + 6}
                  y={top + 9}
                  anchor="start"
                  variant="note"
                >
                  {row.text}
                </PlotLabel>
              ))}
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
      if (!row.text || !isInside(middleX, x) || !isInside(middleY, y))
        return undefined;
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
      if (!href || !isInside(middleX, x) || !isInside(middleY, y))
        return undefined;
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

function layerUses(value: Place) {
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
  const [hasX, hasY] = [layerUses(row.x), layerUses(row.y)];
  const across = { x1, x2, y1: middleY, y2: middleY };
  const up = { x1: middleX, x2: middleX, y1, y2 };
  if (layer.mark === 'rule') {
    if (layerUses(row.x2)) return across;
    if (layerUses(row.y2)) return up;
    if (!hasX) return across;
    if (!hasY) return up;
  }
  // Marks a value on one axis, so it runs along the other.
  if (layer.orient === 'horizontal')
    return place.y?.band || !hasY ? short(up, 'y') : ends(up, 'y', middleY);
  return place.x?.band || !hasX
    ? short(across, 'x')
    : ends(across, 'x', middleX);

  function short(line: typeof across, name: 'x' | 'y') {
    // A tick alone on its axis is a stroke of a rug, not a line across the plot.
    const own = name === 'x' ? hasX : hasY;
    return own || layer.mark === 'rule'
      ? line
      : ends(line, name, name === 'x' ? middleX : middleY);
  }
  function ends(line: typeof across, name: 'x' | 'y', middle: number) {
    return { ...line, [`${name}1`]: middle - 9, [`${name}2`]: middle + 9 };
  }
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
    const angle = (start + end) * Math.PI;
    const radius = row.radius2 === 1 && !row.radius ? reach * 0.68 : outer;
    const [x, y] = [
      centerX + radius * Math.sin(angle),
      centerY - radius * Math.cos(angle),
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
  const [size, middle] = [row.opacity ?? undefined, (start + end) / 2];
  // One arc command cannot close a circle, so every slice takes two.
  function point(share: number, radius: number) {
    return `${centerX + radius * Math.sin(share * 2 * Math.PI)},${centerY - radius * Math.cos(share * 2 * Math.PI)}`;
  }
  function edge(radius: number, to: number, sweep: 0 | 1) {
    return `A${radius},${radius} 0 0 ${sweep} ${point(middle, radius)}A${radius},${radius} 0 0 ${sweep} ${point(to, radius)}`;
  }
  const path = `M${point(start, outer)}${edge(outer, end, 1)}L${point(end, inner)}${
    inner > 0 ? edge(inner, start, 0) : ''
  }Z`;
  return (
    <path
      className="altertable-plot-arc"
      d={path}
      style={{ fill: color, opacity: size }}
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
  const [along, across] = sideways ? ([y, x] as const) : ([x, y] as const);
  if (!along || !across) return null;

  function place(row: PlotRow, name: 'along' | 'across' | 'base') {
    const [first, second] = sideways
      ? (['y', 'x'] as const)
      : (['x', 'y'] as const);
    const placer = name === 'along' ? along : across;
    const value =
      name === 'along'
        ? row[first]
        : name === 'across'
          ? row[second]
          : row[`${second}2`];
    return placer && layerUses(value)
      ? placer.at(value as string | number)
      : NaN;
  }

  return (
    <g>
      <g className="altertable-plot-guide" clipPath={`url(#${clipId})`}>
        {[...paths].map(([key, path]) => {
          const [first] = path;
          const color = path.find(row => row.color)?.color ?? defaultColor;
          const tops = path.map((row): PathPoint => [
            place(row, 'along'),
            place(row, 'across'),
          ]);
          const style = {
            stroke: color,
            strokeWidth: first?.size ?? 2,
            strokeDasharray: first?.dash || undefined,
            opacity: first?.opacity ?? undefined,
          };
          return (
            <g
              key={key}
              {...frame.inGroup(first?.group ?? '')}
              // Curves run left to right, so sideways ones are drawn mirrored.
              transform={sideways ? 'matrix(0 1 1 0 0 0)' : undefined}
            >
              {layer.mark === 'area' ? (
                <Area rows={path} tops={tops} color={color} place={place} />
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
        const [a, b] = [place(row, 'along'), place(row, 'across')];
        if (!row.label || !Number.isFinite(a) || !Number.isFinite(b))
          return null;
        const [cx, cy] = sideways ? [b, a] : [a, b];
        if (!isInside(cx, x) || !isInside(cy, y)) return null;
        // An area is read anywhere below its line, down to its base.
        const base = layer.mark === 'area' ? place(row, 'base') : NaN;
        return (
          <g key={index} {...frame.mark(row)}>
            <circle cx={cx} cy={cy} r={9} fill="transparent" />
            {Number.isFinite(base) && Math.abs(base - b) > 9 && (
              <rect
                {...(sideways
                  ? {
                      x: Math.min(base, b),
                      y: a - 5,
                      width: Math.abs(base - b),
                      height: 10,
                    }
                  : {
                      x: a - 5,
                      y: Math.min(base, b),
                      width: 10,
                      height: Math.abs(base - b),
                    })}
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
  color: string;
  place: (row: PlotRow, name: 'along' | 'base') => number;
};

function Area({ rows, tops, color, place }: AreaProps) {
  const opacity = rows.find(row => typeof row.opacity === 'number')?.opacity;
  const bases = rows.map((row): PathPoint => [
    place(row, 'along'),
    place(row, 'base'),
  ]);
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
    path += `M${x - radius},${y}a${radius},${radius} 0 1 1 ${radius * 2},0a${radius},${radius} 0 1 1 ${-radius * 2},0Z`;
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

/** A shape around the origin, as large to the eye as a circle of `radius`. */
function shapePath(shape: string | null | undefined, radius: number) {
  const half = radius * 0.886;
  switch (shape) {
    case 'square':
      return `M${-half},${-half}h${half * 2}v${half * 2}h${-half * 2}Z`;
    case 'cross': {
      const arm = radius * 0.4;
      const reach = radius * 1.2;
      return `M${-reach},${-arm}H${-arm}V${-reach}H${arm}V${-arm}H${reach}V${arm}H${arm}V${reach}H${-arm}V${arm}H${-reach}Z`;
    }
    case 'diamond': {
      const reach = radius * 1.25;
      return `M0,${-reach}L${reach},0L0,${reach}L${-reach},0Z`;
    }
    case 'triangle-up':
      return triangle(0);
    case 'triangle-right':
      return triangle(1);
    case 'triangle-down':
      return triangle(2);
    case 'triangle-left':
      return triangle(3);
    default:
      return `M${-radius},0a${radius},${radius} 0 1 1 ${radius * 2},0a${radius},${radius} 0 1 1 ${-radius * 2},0Z`;
  }
  function triangle(quarters: number) {
    const side = radius * 1.3;
    const corners = [
      [0, -side],
      [side * 0.95, side * 0.75],
      [-side * 0.95, side * 0.75],
    ].map(([a = 0, b = 0]) => {
      let [x, y] = [a, b];
      for (let turn = 0; turn < quarters; turn++) [x, y] = [-y, x];
      return `${x},${y}`;
    });
    return `M${corners.join('L')}Z`;
  }
}
