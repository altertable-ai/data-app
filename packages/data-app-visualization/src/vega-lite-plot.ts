import { imageAddress, linkAddress } from './plot-address.ts';
import type { PlotAxis } from './plot-layout.ts';
import { shareIn } from './plot-scale.ts';
import { axisKind, axisOf, type Placed } from './vega-lite-axes.ts';
import { placeViews, type Cell } from './vega-lite-cells.ts';
import type { Channel, ChannelName } from './vega-lite-channel.ts';
import { colorsOf, plainColors } from './vega-lite-colors.ts';
import { categoryText, keyOf, type Row } from './vega-lite-data.ts';
import { orientOf, placeMarks, type Place } from './vega-lite-marks.ts';
import type { Params } from './vega-lite-report.ts';
import { scalesOf, type Layer } from './vega-lite-scales.ts';
import { settingNames, settingOf } from './vega-lite-settings.ts';
import { high, low } from './vega-lite-statistics.ts';
import {
  branchOf,
  categoriesOf,
  categoryOf,
  compareBy,
  entriesOf,
  isDiscrete,
  numberAt,
  orderCategories,
  readUnitData,
  splitters,
  textOf,
  type Tuple,
} from './vega-lite-tuples.ts';
import { isConstant, type UnitView, type View } from './vega-lite-view.ts';

/** Past this, each mark's own tooltip and focus would stall the page. */
const mostMarks = 20_000;

/** Turn views and their rows into a `plot` spec and the rows it reads. */
export function shapePlot(view: View, params: Params, given: readonly Row[]) {
  const cells = placeViews(view, given, params);
  const layers = cells.flatMap((cell, index) =>
    cell.layers.map(({ unit, rows, end, apart }, place): Layer => ({
      ...readUnitData(unit, rows, params),
      id: `${index}.${place}`,
      cell,
      end,
      apart,
    }))
  );

  const colorScales = scalesOf('color', layers, users =>
    colorsOf(users, params)
  );
  const colors = [...new Set(colorScales.values())];
  const settings = settingNames.map(
    name =>
      [
        name,
        scalesOf(name, layers, users => settingOf(name, users, colors, params)),
      ] as const
  );
  const plain = plainColors(layers, colors);

  const placed = placeLayers();
  if (!placed.some(({ marks }) => marks.length))
    throw new Error('rows: the transforms and filters left nothing to draw.');
  const axes = {
    x: scalesOf('x', placed, users => axisOf('x', users, params)),
    y: scalesOf('y', placed, users => axisOf('y', users, params)),
  };
  const rows = placed.flatMap(rowsOf);
  if (rows.length > mostMarks)
    throw new Error(
      `rows: this draws ${rows.length} marks, more than a page can show. Aggregate or bin them, or keep at most ${mostMarks}.`
    );

  const settingScales = settings.flatMap(([, scales]) => [
    ...new Set(scales.values()),
  ]);
  // One key for shapes or dashes that repeat the colors.
  const covered = new Set(settingScales.map(({ covers }) => covers));
  return {
    spec: {
      type: 'plot',
      views: cells.map(viewOf),
      keys: [
        ...colors.filter(color => !covered.has(color)),
        ...settingScales,
      ].flatMap(({ key }) => key ?? []),
      ...columnsOf(rows),
    },
    rows,
  };

  function placeLayers(): Placed[] {
    const kinds = {
      x: scalesOf('x', layers, users => axisKind('x', users)),
      y: scalesOf('y', layers, users => axisKind('y', users)),
    };
    return layers.map(layer => {
      const { unit, id, cell, tuples } = layer;
      const own = { x: kinds.x.get(id), y: kinds.y.get(id) };
      const orient = orientOf(unit, own);
      const color =
        colorScales.get(id) ??
        colors.find(({ users }) => users.some(user => user.cell === cell));
      const places = new Map(
        unit.order.length
          ? tuples
              .toSorted(compareBy(unit.order))
              .map((tuple, index) => [tuple, index])
          : []
      );
      const marks = placeMarks(
        layer,
        own,
        orient,
        tuple => places.get(tuple) ?? color?.rank(layer, tuple) ?? 0
      );
      return { ...layer, orient, marks };
    });
  }

  function viewOf(cell: Cell) {
    const own = placed.filter(layer => layer.cell === cell);
    function axis(name: 'x' | 'y', end = false) {
      const user = own.find(
        ({ id, ...layer }) =>
          axes[name].has(id) && (name === 'x' || layer.end === end)
      );
      return user && axes[name].get(user.id);
    }
    return {
      title: cell.title,
      column: cell.x,
      row: cell.y,
      ...(cell.width > 1 && { columnSpan: cell.width }),
      ...(cell.height > 1 && { rowSpan: cell.height }),
      x: axis('x'),
      y: axis('y'),
      yEnd: axis('y', true),
      layers: own.map(({ id, unit, orient, end }) => ({
        id,
        mark: markOf(unit.mark),
        ...(orient === 'horizontal' && { orient }),
        ...(end && { axis: 'end' }),
        anchor: unit.options.anchor,
        placement: unit.options.placement,
      })),
    };
  }

  /** One row for each mark a layer draws. */
  function rowsOf(layer: Placed): Row[] {
    const { unit, id, orient } = layer;
    const { mark, channels, options } = unit;
    const joined = isJoined(mark);
    const series = splitters(unit);
    const [xAxis, yAxis] = [axes.x.get(id), axes.y.get(id)];
    const [offsetX, offsetY] = [
      offsetReader(layer, 'xOffset'),
      offsetReader(layer, 'yOffset'),
    ];
    const radii = radiusReader(layer);
    const read = readingOf(layer);
    // Text beside marks repeats them, but on its own it is what people read.
    const inert =
      isInert(unit) &&
      layers.some(other => other.cell === layer.cell && !isInert(other.unit));
    // A band around a line, or a region behind the data, lets both show.
    const isFaint =
      (mark === 'area' && (channels.x2 || channels.y2)) ||
      (mark === 'rect' && isConstant(unit));

    return (joined ? sortAlong() : layer.marks).flatMap((mark, index) => {
      const { tuple } = mark;
      const [x, x2, y, y2] = [
        placeOn(xAxis, mark.x),
        placeOn(xAxis, mark.x2),
        placeOn(yAxis, mark.y),
        placeOn(yAxis, mark.y2),
      ];
      const missing =
        (channels.x && x === undefined) || (channels.y && y === undefined);
      if (missing && !joined) return [];
      const text = writtenOn(layer, tuple);
      if (unit.mark === 'text' && !text) return [];
      const image =
        unit.mark === 'image'
          ? imageAddress(
              channels.url ? tuple.values.get(channels.url) : options.url
            )
          : undefined;
      if (unit.mark === 'image' && !image) return [];
      const setting = Object.fromEntries(
        settings.map(([name, scales]) => [
          name,
          scales.get(id)?.read(layer, tuple),
        ])
      );
      const paint = colorScales.get(id)?.paint(layer, tuple);
      const [inX, inY] = [offsetX?.(tuple), offsetY?.(tuple)];
      const row = {
        layer: id,
        ...(!missing && !tuple.filler && !inert && read(tuple, index)),
        group: paint?.group,
        path: joined
          ? JSON.stringify(
              series.map(channel => keyOf(tuple.values.get(channel)))
            )
          : undefined,
        x,
        x2,
        y,
        y2,
        xOffset: inX?.start,
        xSpan: inX?.span,
        yOffset: inY?.start,
        ySpan: inY?.span,
        theta: mark.theta,
        theta2: mark.theta2,
        ...radii(tuple, setting.radius),
        color: paint?.color ?? plain.get(id),
        size: setting.size ?? setting.strokeWidth,
        opacity: setting.opacity ?? (isFaint ? 0.25 : undefined),
        shape: setting.shape ?? (unit.mark === 'square' ? 'square' : undefined),
        dash: setting.strokeDash,
        angle: setting.angle,
        text,
        image,
        href: channels.href && linkAddress(tuple.values.get(channels.href)),
      };
      return [
        Object.fromEntries(
          Object.entries(row).filter(([, value]) => value !== undefined)
        ),
      ];
    });

    /** Joined marks run along the axis, unless the spec orders them. */
    function sortAlong() {
      if (unit.order.length) {
        const compare = compareBy(unit.order);
        return layer.marks.toSorted((a, b) => compare(a.tuple, b.tuple));
      }
      const [along, axis] =
        orient === 'vertical'
          ? (['x', xAxis] as const)
          : (['y', yAxis] as const);
      const places =
        axis?.scale === 'band' &&
        new Map(axis.domain.map((key, index) => [key, index]));
      function place(value: Place | undefined) {
        return places ? (places.get(String(value)) ?? -1) : Number(value);
      }
      return layer.marks.toSorted((a, b) => place(a[along]) - place(b[along]));
    }
  }

  /** The words a mark draws: its text, or what a line at a constant marks. */
  function writtenOn(layer: Layer, tuple: Tuple): string | undefined {
    const { mark, channels, options } = layer.unit;
    if (mark === 'rule')
      return isConstant(layer.unit)
        ? (channels.y?.title ?? channels.x?.title ?? undefined)
        : undefined;
    if (mark !== 'text') return undefined;
    const channel = branchOf(channels.text, tuple, params);
    if (!channel) return options.text;
    const value = tuple.values.get(channel);
    if (value === null || value === undefined) return undefined;
    if (Array.isArray(value)) return value.map(String).join(' ');
    const format = channel.guide.format ?? channels.text?.guide.format;
    return format ? format(value) : textOf({ data: layer, channel, tuple });
  }
}

/** Where a mark ends on its axis. Those that reach for its edge end there. */
function placeOn(axis: PlotAxis | undefined, value: Place | undefined) {
  if (typeof value !== 'number' || !axis || axis.scale === 'band') return value;
  if (value === Infinity) return Math.max(...axis.domain);
  // A log scale has no zero for bars to start from.
  return value === -Infinity || (axis.scale === 'log' && value <= 0)
    ? Math.min(...axis.domain)
    : value;
}

/** Places inside a category's band, for `xOffset` and `yOffset`. */
function offsetReader(layer: Layer, name: 'xOffset' | 'yOffset') {
  const { unit, tuples } = layer;
  const channel = unit.channels[name];
  if (!channel || channel.value) return undefined;
  if (!isDiscrete(channel)) {
    const numbers = tuples.flatMap(
      tuple => numberAt(tuple.values.get(channel)) ?? []
    );
    const range = [low(numbers), high(numbers)] as const;
    const share = shareIn({ scale: 'linear' }, range);
    return (tuple: Tuple) => ({
      start: share(numberAt(tuple.values.get(channel)) ?? range[0]),
      span: 0,
    });
  }
  // Bars that show the colors' own categories stand in the key's order.
  const { color } = unit.channels;
  const lead =
    color?.field && color.field.name === channel.field?.name && !channel.sort
      ? color
      : channel;
  const order = orderCategories(
    [{ data: layer, channel: lead }],
    categoriesOf(entriesOf(layer, channel))
  );
  return (tuple: Tuple) => ({
    start:
      Math.max(0, order.indexOf(categoryOf({ data: layer, channel, tuple }))) /
      order.length,
    span: 1 / order.length,
  });
}

/** Where arcs start and end from the middle, as shares of the radius. */
function radiusReader(layer: Layer) {
  const { unit, tuples } = layer;
  const { radius, radius2, theta } = unit.channels;
  if (!radius && !theta && unit.mark !== 'arc') return () => ({});
  const rings =
    radius && isDiscrete(radius)
      ? categoriesOf(entriesOf(layer, radius)).size
      : undefined;
  const most =
    radius &&
    high(tuples.flatMap(tuple => numberAt(tuple.values.get(radius)) ?? []));
  return (tuple: Tuple, outer: number | string | undefined) => {
    if (typeof outer !== 'number') return { radius: 0, radius2: 1 };
    if (rings) return { radius: outer - 1 / rings, radius2: outer };
    const inner = radius2 && numberAt(tuple.values.get(radius2));
    return {
      radius:
        inner === undefined || !most ? 0 : Math.sqrt(Math.max(0, inner / most)),
      radius2: outer,
    };
  };
}

/** Channels that a mark reads out when the spec lists no tooltip. */
const readOut: readonly ChannelName[] = [
  'x',
  'x2',
  'y',
  'y2',
  'color',
  'theta',
  'radius',
  'size',
  'strokeWidth',
  'shape',
  'opacity',
  'strokeDash',
  'angle',
  'text',
];

/** A mark's name and values, from its tooltip or from every channel. */
function readingOf(layer: Layer) {
  const { channels, tooltip, detail } = layer.unit;
  const byTitle = new Map<string, Channel>();
  for (const channel of tooltip ?? [
    ...readOut.flatMap(name => channels[name] ?? []),
    ...detail,
  ]) {
    const title = channel.title ?? channel.name;
    if ((channel.field || channel.aggregate) && !byTitle.has(title))
      byTitle.set(title, channel);
  }
  const lines = [...byTitle];
  // A category's own row or column names a mark better than a date does.
  const named =
    lines.find(
      ([, channel]) =>
        (channel === channels.x || channel === channels.y) &&
        (channel.type === 'nominal' || channel.type === 'ordinal')
    ) ??
    lines.find(
      ([, { type, bin, aggregate }]) =>
        type !== 'quantitative' || (bin && !aggregate)
    );
  const { description } = channels;

  return (tuple: Tuple, index: number) => {
    function read(channel: Channel) {
      const value = tuple.values.get(channel);
      return value === null || value === undefined
        ? '—'
        : textOf({ data: layer, channel, tuple });
    }
    const [only] = lines;
    const label = description
      ? categoryText(tuple.values.get(description))
      : named
        ? read(named[1])
        : tuple.rows.length === 1 || !only
          ? `Row ${index + 1}`
          : only[0];
    return {
      label: label.trim() ? label : '(blank)',
      reading: lines
        .filter(line => description || line !== named)
        .map(([title, channel]) => `${title}: ${read(channel)}`)
        .join('\n'),
    };
  };
}

function isJoined(mark: UnitView['mark']) {
  return mark === 'line' || mark === 'area' || mark === 'trail';
}

/** Marks that repeat what others say, or only guide the eye. */
function isInert(unit: UnitView) {
  const { mark, options } = unit;
  return (
    mark === 'text' ||
    options.part === 'median' ||
    options.part === 'whisker' ||
    isConstant(unit)
  );
}

function markOf(mark: UnitView['mark']) {
  if (mark === 'rect') return 'bar';
  return mark === 'circle' || mark === 'square' ? 'point' : mark;
}

/** Name the columns that some row fills. */
function columnsOf(rows: readonly Row[]) {
  const names = new Set(rows.flatMap(row => Object.keys(row)));
  return Object.fromEntries([...names].map(name => [name, name]));
}
