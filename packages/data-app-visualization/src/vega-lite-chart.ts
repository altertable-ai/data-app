import {
  formatMetric,
  formatNumber,
  type MetricFormat,
} from '@altertable/data-app/format';

import { binsIn } from './vega-lite-bins.ts';
import type { Channel, ChannelName, Setting } from './vega-lite-channel.ts';
import type { Row } from './vega-lite-data.ts';
import { dateText, isLasting } from './vega-lite-dates.ts';
import type { Params } from './vega-lite-report.ts';
import {
  categoriesOf,
  categoryOf,
  entriesOf,
  isDiscrete,
  numberAt,
  orderCategories,
  overlapError,
  readUnitData,
  stackOf,
  textOf,
  type UnitData,
} from './vega-lite-tuples.ts';
import { isConstant, type UnitView, type View } from './vega-lite-view.ts';

// Recognizes the views that one of the SDK's own charts draws. Those know their
// data, so they zoom, compare, and label it better than separate marks can.

type Chart = {
  /** What the chart decides itself, though a plot would follow the spec. */
  ignored: ReadonlySet<string>;
  /** The spec of the visualization, and the rows it reads. */
  shape: (rows: readonly Row[]) => { spec: object; rows: Row[] };
};
type Measure = { channel: Channel; format: MetricFormat | undefined };
type Position = {
  kind: 'category' | 'time' | 'number' | 'bin';
  channel: Channel;
};
type Series = {
  unit: UnitView;
  mark: 'line' | 'area' | 'bar';
  horizontal: boolean;
  position: Position;
  value: Measure;
  /** Splits the layer into one series per category. */
  color: Channel | undefined;
  /** Names the layer's only series. */
  name: string | undefined;
  stacked: boolean;
  end: boolean;
};
type Reference = { value: number; label: string | undefined };

/** The chart that draws a view, or undefined when only a plot can. */
export function chartOf(view: View, params: Params): Chart | undefined {
  const ignored = new Set<string>();
  const shape = view.kind === 'layer' ? readLayers(view) : readUnit(view);
  return shape && { ignored, shape };

  function readUnit(view: View): Chart['shape'] | undefined {
    if (!isPlainUnit(view)) return undefined;
    switch (view.mark) {
      case 'line':
      case 'area':
      case 'bar': {
        const series = readSeries(view);
        return series && (rows => shapeSeries([series], [], rows, params));
      }
      case 'arc':
        return readPie(view);
      case 'rect':
        return readHeatmap(view);
      case 'point':
      case 'circle':
        return readScatter(view);
      default:
        return undefined;
    }
  }

  function readLayers(
    view: Extract<View, { kind: 'layer' }>
  ): Chart['shape'] | undefined {
    if (view.steps.length || view.data) return undefined;
    const layers: Series[] = [];
    const references: Reference[] = [];
    for (const child of view.children) {
      if (!isPlainUnit(child)) return undefined;
      if (isConstant(child)) {
        const reference = readReference(child);
        if (!reference) return undefined;
        references.push(reference);
      } else {
        const series = readSeries(child, child === view.end);
        if (!series || series.horizontal) return undefined;
        layers.push(series);
      }
    }
    const places = new Set(layers.map(layer => identity(layer.position)));
    if (places.size !== 1) return undefined;
    if (view.resolve.color) ignored.add('resolve.scale.color');
    return rows => shapeSeries(layers, references, rows, params);
  }

  /** Leaves what a chart decides itself to the chart. */
  function leave({ written }: Channel, ...settings: Setting[]) {
    for (const setting of settings) {
      const path = written[setting];
      if (path) ignored.add(path);
    }
  }

  /** The unit as a chart reads it, which writes its own tooltips. */
  function plainly(unit: UnitView, channels: UnitView['channels']): UnitView {
    leaveTooltip(unit);
    return { ...unit, tooltip: undefined, channels };
  }

  function leaveTooltip({ tooltip }: UnitView) {
    for (const { path } of tooltip ?? []) ignored.add(path);
  }

  function readCategory(channel: Channel | undefined): Channel | undefined {
    if (!channel || channel.aggregate || channel.bin || !isPlain(channel))
      return undefined;
    if (channel.unit ? !('unit' in channel.unit) : !isDiscrete(channel))
      return undefined;
    leave(channel, 'format', 'values', 'hidden', 'zero', 'nice');
    // Even a year or a month is a category here, with a place of its own.
    return { ...channel, type: 'ordinal' };
  }

  /** A category named in a legend, whose list of colors also orders it. */
  function readLegend(channel: Channel | undefined): Channel | undefined {
    const category = readCategory(channel);
    if (!category) return undefined;
    leave(category, 'title');
    const { scale, sort } = category;
    return {
      ...category,
      sort: scale.domain ? { by: 'list', values: scale.domain } : sort,
      scale: { ...scale, domain: undefined },
    };
  }

  function readMeasure(channel: Channel | undefined): Measure | undefined {
    if (
      channel?.type !== 'quantitative' ||
      channel.bin ||
      channel.unit ||
      channel.scale.domain ||
      !isPlain(channel) ||
      isDiscrete(channel)
    )
      return undefined;
    const { pattern } = channel.guide;
    const format = pattern === undefined ? undefined : metricFormat(pattern);
    leave(channel, 'values', 'hidden', 'zero', 'nice');
    if (!format) leave(channel, 'format');
    return { channel, format };
  }

  function readPosition(
    channel: Channel | undefined,
    mark: Series['mark']
  ): Position | undefined {
    if (!channel || channel.aggregate || channel.scale.domain) return undefined;
    if (channel.stack || !isPlain(channel)) return undefined;
    const { bin, unit, type, sort } = channel;
    const lasting = unit && 'unit' in unit && isLasting(unit.unit);
    const kind = bin
      ? 'bin'
      : lasting || (type === 'temporal' && !unit)
        ? 'time'
        : type === 'quantitative' && !isDiscrete(channel)
          ? 'number'
          : 'category';
    if (kind === 'category') {
      const category = readCategory(channel);
      return category && { kind, channel: category };
    }
    // Chart draws bars at categories, dates, and whole bins only.
    if (kind === 'bin' ? mark !== 'bar' || bin?.binned : unit && !lasting)
      return undefined;
    if (kind === 'number' && mark === 'bar') return undefined;
    // An axis follows its values, so it has no order of its own.
    if (sort && sort.by !== 'row' && (sort.by !== 'value' || sort.descending))
      return undefined;
    leave(channel, 'format', 'values', 'hidden', 'zero', 'nice');
    return { kind, channel: { ...channel, sort: undefined } };
  }

  function readSeries(unit: UnitView, end = false): Series | undefined {
    const { mark, channels, options } = unit;
    if (mark !== 'line' && mark !== 'area' && mark !== 'bar') return undefined;
    const horizontal =
      mark === 'bar' &&
      channels.y !== undefined &&
      !channels.y.aggregate &&
      !channels.y.bin &&
      isDiscrete(channels.y);
    const [along, across] = horizontal
      ? (['y', 'x'] as const)
      : (['x', 'y'] as const);
    const beside = `${along}Offset` as const;
    if (!hasOnly(unit, along, across, 'color', beside)) return undefined;
    if (options.orient && (options.orient === 'horizontal') !== horizontal)
      return undefined;
    const position = readPosition(channels[along], mark);
    const value = readMeasure(channels[across]);
    if (!position || !value) return undefined;
    const { stack } = value.channel;
    if (stack === 'normalize' || stack === 'center') return undefined;

    // Lines stack only when asked to, which Chart does not do.
    if (mark === 'line' && stack) return undefined;

    const offset = channels[beside];
    const split =
      horizontal && !offset && repeats(channels.color, channels.y)
        ? leaveOut(channels.color)
        : readSplit(channels.color);
    if (!split) return undefined;
    const { color, name } = split;
    if (
      offset &&
      !(mark === 'bar' && readCategory(offset) && repeats(color, offset))
    )
      return undefined;

    const plain = plainly(unit, {
      [along]: position.channel,
      [across]: value.channel,
      ...(offset && { [beside]: offset }),
      ...(color && { color }),
    });
    return {
      unit: plain,
      mark,
      horizontal,
      position,
      value,
      color,
      name,
      stacked:
        color !== undefined &&
        mark !== 'line' &&
        stackOf(plain, across, along) !== undefined,
      end,
    };
  }

  /** What splits a layer into series, or names the only one. */
  function readSplit(
    channel: Channel | undefined
  ): Pick<Series, 'color' | 'name'> | undefined {
    if (!channel) return { color: undefined, name: undefined };
    if (!channel.datum) {
      const color = readLegend(channel);
      return color && { color, name: undefined };
    }
    const name = isPlain(channel) && channel.datum(undefined, params);
    if (typeof name !== 'string' || !name.trim()) return undefined;
    leave(channel, 'title');
    return { color: undefined, name };
  }

  /** A color per row would repeat the names beside the rows. */
  function leaveOut(
    channel: Channel | undefined
  ): Pick<Series, 'color' | 'name'> {
    if (channel) ignored.add(channel.path);
    return { color: undefined, name: undefined };
  }

  /** A line across the chart at one value. */
  function readReference(unit: UnitView): Reference | undefined {
    const { y, color } = unit.channels;
    if (unit.mark !== 'rule' || !y?.datum || !isPlain(y)) return undefined;
    if (!hasOnly(unit, 'y', 'color')) return undefined;
    const value = y.datum(undefined, params);
    if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
    leaveTooltip(unit);
    if (color) ignored.add(color.path);
    return { value, label: y.title ?? undefined };
  }

  function readPie(unit: UnitView): Chart['shape'] | undefined {
    if (!hasOnly(unit, 'theta', 'color')) return undefined;
    const label = readLegend(unit.channels.color);
    const value = readMeasure(unit.channels.theta);
    if (!label || !value) return undefined;
    const plain = plainly(unit, { color: label, theta: value.channel });
    return rows => shapePie(label, value, readUnitData(plain, rows, params));
  }

  function readHeatmap(unit: UnitView): Chart['shape'] | undefined {
    if (!hasOnly(unit, 'x', 'y', 'color')) return undefined;
    const [x, y] = [unit.channels.x, unit.channels.y].map(channel =>
      channel?.scale.domain ? undefined : readCategory(channel)
    );
    const value = readMeasure(unit.channels.color);
    if (!x || !y || !value) return undefined;
    const plain = plainly(unit, { x, y, color: value.channel });
    return rows =>
      shapeHeatmap({ x, y, value }, readUnitData(plain, rows, params));
  }

  function readScatter(unit: UnitView): Chart['shape'] | undefined {
    const { channels, tooltip = [] } = unit;
    if (!hasOnly(unit, 'x', 'y', 'color')) return undefined;
    const [x, y] = [readMeasure(channels.x), readMeasure(channels.y)];
    if (!x || !y) return undefined;
    if ([x, y].some(({ channel }) => channel.aggregate || channel.stack))
      return undefined;
    const group = channels.color && readLegend(channels.color);
    if (channels.color && !group) return undefined;
    // Only a plot reads more than a point's name, x, y, and group.
    const [label, ...more] = tooltip;
    if (more.length || label?.aggregate || (label && !isPlain(label)))
      return undefined;
    const plain = {
      ...unit,
      channels: { x: x.channel, y: y.channel, ...(group && { color: group }) },
    };
    return rows =>
      shapeScatter({ x, y, label, group }, readUnitData(plain, rows, params));
  }
}

/** Whether a unit has only these channels, besides a tooltip. */
function hasOnly(unit: UnitView, ...names: ChannelName[]) {
  return (
    !unit.detail.length &&
    !unit.order.length &&
    Object.keys(unit.channels).every(name =>
      names.some(known => known === name)
    )
  );
}

/** Whether two channels show the same column. */
function repeats(channel: Channel | undefined, other: Channel | undefined) {
  return (
    channel?.field !== undefined &&
    !channel.aggregate &&
    channel.field.name === other?.field?.name
  );
}

/** A mark alone, on the rows as the query returns them. */
function isPlainUnit(view: View): view is View & UnitView {
  return view.kind === 'unit' && !view.steps.length && !view.data;
}

/** Whether a channel asks for nothing that only a plot draws. */
function isPlain({
  conditions,
  impute,
  centered,
  value,
  best,
  guide,
  scale,
}: Channel) {
  return (
    !conditions.length &&
    !impute &&
    !centered &&
    !value &&
    !best &&
    !guide.label &&
    !scale.raw &&
    !scale.reverse &&
    !scale.union &&
    scale.min === undefined &&
    scale.max === undefined &&
    scale.middle === undefined &&
    ['linear', 'time', 'band', undefined].includes(scale.type)
  );
}

/** What two layers must share to share an axis. */
function identity({ kind, channel }: Position) {
  const { field, unit, bin, sort } = channel;
  return JSON.stringify([kind, field?.name, unit, bin, sort]);
}

/** The metric format a d3 number format names, if it has one. */
function metricFormat(pattern: string): MetricFormat | undefined {
  const match = /^(\+)?(\$)?,?(?:\.(\d{1,2}))?~?([sfd%])?$/.exec(pattern);
  if (!match) return undefined;
  const [, sign, dollar, places, type] = match;
  const digits =
    places === undefined ? {} : { maximumFractionDigits: Number(places) };
  if (type === '%' && !dollar)
    return { kind: 'ratio', ...digits, ...(sign && { signed: true }) };
  if (!dollar || sign || type === '%') return undefined;
  return type === 's'
    ? { kind: 'currency', currency: 'USD', compact: true }
    : { kind: 'currency', currency: 'USD', ...digits };
}

// Rows --------------------------------------------------------------------

function headingOf({ title, name }: Channel) {
  return title ?? name;
}

function ordered(data: UnitData, channel: Channel) {
  return orderCategories(
    [{ data, channel }],
    categoriesOf(entriesOf(data, channel))
  );
}

/** The one value at each place, for each part of it. */
function valuesOf(
  data: UnitData,
  value: Channel,
  place: Channel,
  part?: Channel
) {
  const values = new Map<string, Map<string | undefined, number | null>>();
  for (const tuple of data.tuples) {
    const at = categoryOf({ data, channel: place, tuple });
    const own = part && categoryOf({ data, channel: part, tuple });
    const parts =
      values.get(at) ?? new Map<string | undefined, number | null>();
    if (parts.has(own)) throw overlapError(value, at);
    parts.set(own, numberAt(tuple.values.get(value)) ?? null);
    values.set(at, parts);
  }
  return values;
}

function missingError({ path, field }: Channel) {
  return new Error(
    `${path}.field: "${field?.name}" has missing values. Filter them in SQL.`
  );
}

/** Every place along the axis in order, by what tells it apart, and as the
 * chart reads it. */
function placesOf(
  { kind, channel }: Position,
  data: UnitData,
  rows: readonly Row[],
  params: Params
): [key: string, x: string | number][] {
  const entries = categoriesOf(entriesOf(data, channel));
  if (kind === 'category')
    return orderCategories([{ data, channel }], entries).map(key => [key, key]);
  // A missing value would silently leave a row out.
  if (data.tuples.some(({ values }) => values.get(channel) === null))
    throw missingError(channel);
  const { bin, field } = channel;
  if (kind === 'bin' && bin && field) {
    const { count, edges } = binsIn(bin, field, rows, params);
    const name = data.names.get(channel);
    return Array.from({ length: count }, (_, index) => {
      const key = name?.key(...edges(index)) ?? '';
      return [key, key];
    });
  }
  return orderCategories([{ data, channel }], entries).map(key => {
    const value = entries.get(key)?.tuple.values.get(channel);
    return [key, value instanceof Date ? dateText(value) : Number(value)];
  });
}

function shapeSeries(
  layers: readonly Series[],
  references: readonly Reference[],
  rows: readonly Row[],
  params: Params
) {
  const read = layers.map(layer => readUnitData(layer.unit, rows, params));
  const [lead] = layers;
  const [first] = read;
  if (!lead || !first) throw new Error('layer: expected at least one series.');
  const { position } = lead;
  const places = placesOf(position, first, rows, params);
  const shaped = places.map(([, x]): Row => ({ x }));
  const ids = new Set<string>();
  const series = layers.flatMap((layer, index) => {
    const data = read[index] as UnitData;
    const { mark, color, stacked, name } = layer;
    const value = layer.value.channel;
    const values = valuesOf(data, value, layer.position.channel, color);
    // An empty bin holds no rows, which is a count, not a missing value.
    const empty =
      position.kind === 'bin' && value.aggregate === 'count' ? 0 : null;
    return (color ? ordered(data, color) : [undefined]).map((part, place) => {
      const key = `v${index}_${place}`;
      const column = places.map(([at]) => {
        const amount = values.get(at)?.get(part) ?? empty;
        // Vega fills stacked areas with zero where a series has no value.
        return stacked && mark === 'area' ? (amount ?? 0) : amount;
      });
      if (mark !== 'bar') checkGaps(value, mark, part, column);
      for (const [at, row] of shaped.entries()) row[key] = column[at];
      let id = part ?? name ?? value.field?.name ?? 'count';
      if (ids.has(id)) id = `${id}-${index}`;
      ids.add(id);
      return {
        id,
        label: part ?? name ?? headingOf(value),
        value: key,
        mark,
        ...(stacked && { stack: `stack-${index}` }),
        ...(layer.end && { axis: 'end' }),
        valueFormat: layer.value.format,
      };
    });
  });
  const { format } = lead.value;
  return {
    spec: {
      type: 'chart',
      x: 'x',
      xLabel: joinLabels(layers.map(layer => layer.position.channel.title)),
      yLabel: axisLabels(layers),
      orientation: lead.horizontal
        ? 'horizontal'
        : // Rows would hide the order that bins and calendar units run in.
          position.kind === 'bin' ||
            (position.kind === 'category' && position.channel.unit)
          ? 'vertical'
          : undefined,
      categorical:
        position.kind === 'category' || position.kind === 'bin' || undefined,
      series,
      references: references.map(({ value, label }) => ({
        value,
        label:
          label ?? (format ? formatMetric(value, format) : formatNumber(value)),
      })),
    },
    rows: shaped,
  };
}

/** Titles beside each value axis, where the legend does not have them already. */
function axisLabels(layers: readonly Series[]) {
  const [start, end] = [
    layers.filter(layer => !layer.end),
    layers.filter(layer => layer.end),
  ];
  function written(sharing: readonly Series[]) {
    return joinLabels(
      sharing.map(({ color, name, value }) =>
        color || name || layers.length === 1 ? value.channel.title : undefined
      )
    );
  }
  const [startLabel, endLabel] = [written(start), written(end)];
  if (!endLabel) return startLabel;
  // Two axes are named together, so the other takes its default name.
  return {
    start:
      startLabel ??
      joinLabels(start.map(layer => headingOf(layer.value.channel))),
    end: endLabel,
  };
}

/** Layers that share an axis name it together, as in Vega. */
function joinLabels(labels: readonly (string | null | undefined)[]) {
  return [...new Set(labels.filter(Boolean))].join(', ') || undefined;
}

/** A line of lone points would vanish: each one draws as a dash. */
function checkGaps(
  value: Channel,
  mark: string,
  name: string | undefined,
  column: readonly (number | null)[]
) {
  const drawn = column.filter(amount => amount !== null).length;
  const joined = column.some(
    (amount, index) =>
      index > 0 && amount !== null && column[index - 1] !== null
  );
  if (drawn > 1 && !joined)
    throw new Error(
      `${value.path}: ${name === undefined ? 'this series' : `"${name}"`} has no two neighboring values, so it cannot draw a ${mark}. Align the x values of every series in SQL.`
    );
}

/** One row per part: a whole has no gaps or losses. */
function shapePie(label: Channel, value: Measure, data: UnitData) {
  const values = valuesOf(data, value.channel, label);
  return {
    spec: {
      type: 'pie',
      id: 'label',
      label: 'label',
      value: 'value',
      valueFormat: value.format,
    },
    rows: ordered(data, label).map(part => {
      const amount = values.get(part)?.get(undefined) ?? null;
      if (amount === null || amount < 0)
        throw new Error(
          `${value.channel.path}: "${part}" is ${amount === null ? 'missing' : 'negative'}, which this chart cannot draw. Filter it in SQL${amount === null ? '' : ', or draw bars'}.`
        );
      return { label: part, value: amount };
    }),
  };
}

function shapeHeatmap(
  { x, y, value }: { x: Channel; y: Channel; value: Measure },
  data: UnitData
) {
  const cells = [...valuesOf(data, value.channel, x, y)].flatMap(
    ([column, parts]) =>
      [...parts].map(([row, amount]) => ({ x: column, y: row, value: amount }))
  );
  return {
    spec: {
      type: 'heatmap',
      x: 'x',
      y: 'y',
      value: 'value',
      xLabel: x.title ?? undefined,
      yLabel: y.title ?? undefined,
      valueLabel: headingOf(value.channel),
      xOrder: ordered(data, x),
      yOrder: ordered(data, y),
      valueFormat: value.format,
    },
    rows: cells,
  };
}

function shapeScatter(
  {
    x,
    y,
    label,
    group,
  }: {
    x: Measure;
    y: Measure;
    label: Channel | undefined;
    group: Channel | undefined;
  },
  data: UnitData
) {
  function coordinate(
    { channel }: Measure,
    values: ReadonlyMap<Channel, unknown>
  ) {
    const value = numberAt(values.get(channel));
    if (value === undefined) throw missingError(channel);
    return value;
  }
  const points = data.tuples.map((tuple, index) => ({
    id: String(index),
    label: label ? textOf({ data, channel: label, tuple }) : `Row ${index + 1}`,
    x: coordinate(x, tuple.values),
    y: coordinate(y, tuple.values),
    group: group && categoryOf({ data, channel: group, tuple }),
  }));
  // Colors follow the order in which points first name each group.
  const order = group ? ordered(data, group) : [];
  const places = new Map(order.map((name, index) => [name, index]));
  return {
    spec: {
      type: 'scatter',
      id: 'id',
      label: 'label',
      x: 'x',
      y: 'y',
      xLabel: headingOf(x.channel),
      yLabel: headingOf(y.channel),
      group: group && 'group',
      xFormat: x.format,
      yFormat: y.format,
    },
    rows: points.toSorted(
      (a, b) =>
        (places.get(a.group ?? '') ?? 0) - (places.get(b.group ?? '') ?? 0)
    ),
  };
}
