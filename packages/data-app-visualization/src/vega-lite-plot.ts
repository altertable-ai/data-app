import { dateTicks } from './chart-model.ts';
import { colorScale } from './chart-scales.ts';
import { axisValueFormatter } from './chart-value-format.ts';
import { chartPaletteColor } from './chartColor.ts';
import { imageAddress, linkAddress } from './plot-address.ts';
import {
  scaleTicks,
  shareIn,
  type ScaleShape,
  type ScaleType,
} from './plot-scale.ts';
import {
  categoryText,
  compareValues,
  groupRows,
  rawText,
  type Row,
} from './vega-lite-data.ts';
import { toDate } from './vega-lite-dates.ts';
import { plainNumber } from './vega-lite-format.ts';
import {
  categoryOf,
  channelsOf,
  compareBy,
  dayName,
  isDiscrete,
  kindOf,
  nameReader,
  numberAt,
  orientOf,
  placeMarks,
  readTuples,
  splitters,
  stackOf,
  type AxisKind,
  type Mark,
  type Place,
  type Tuple,
} from './vega-lite-marks.ts';
import type { Formula, Params } from './vega-lite-report.ts';
import {
  high,
  keyOf,
  low,
  quantile,
  sorted,
  sum,
} from './vega-lite-statistics.ts';
import {
  binReader,
  measure,
  runTransforms,
  unitReader,
} from './vega-lite-transform.ts';
import type {
  Channel,
  ChannelName,
  Resolve,
  UnitView,
  View,
} from './vega-lite-view.ts';

/** Past this, each mark's own tooltip and focus would stall the page. */
const mostMarks = 20_000;

/** A spec's views and values, read without any rows. */
type PlotPlan = {
  view: View;
  params: { name: string; read: Formula }[];
};

/** A view placed on the page, with the rows each of its layers draws. */
type Cell = {
  title: string | undefined;
  x: number;
  y: number;
  width: number;
  height: number;
  layers: Layer[];
  /** Views with the same name here share the scale. */
  scales: Partial<Record<string, string>>;
  /** Scales an inner view keeps to itself. */
  own: ReadonlySet<string>;
};
type Layer = {
  unit: UnitView;
  rows: readonly Row[];
  end: boolean;
  /** Layers that keep a scale apart name it here. */
  apart: Partial<Record<string, string>>;
};
/** A layer once its rows became marks. */
type Drawn = Layer & {
  id: string;
  cell: Cell;
  tuples: readonly Tuple[];
  marks: Mark[];
  orient: 'horizontal' | 'vertical';
  names: Map<Channel, (value: unknown, end?: unknown) => string>;
};

const scaled = [
  'x',
  'y',
  'color',
  'size',
  'shape',
  'opacity',
  'strokeDash',
  'strokeWidth',
  'radius',
  'angle',
];
const shapes = [
  'circle',
  'square',
  'cross',
  'diamond',
  'triangle-up',
  'triangle-down',
  'triangle-right',
  'triangle-left',
] as const;
const dashes = ['', '6 4', '2 3', '10 4 2 4', '1 4', '12 6'];

/** Turn views and their rows into a `plot` spec and the rows it reads. */
export function shapePlot(plan: PlotPlan, given: readonly Row[]) {
  const params: Params = new Map();
  for (const { name, read } of plan.params)
    params.set(name, read(undefined, params));
  let ids = 0;
  const cells = evaluate(plan.view, given);
  const layers = cells.flatMap((cell, index) =>
    cell.layers.map((layer, place): Drawn => {
      const tuples = readTuples(layer.unit, layer.rows, params);
      return {
        ...layer,
        id: `${index}.${place}`,
        cell,
        tuples,
        marks: [],
        orient: 'vertical',
        names: new Map(
          channelsOf(layer.unit).map(channel => [
            channel,
            nameReader(channel, layer.rows),
          ])
        ),
      };
    })
  );

  const colors = grouped('color', layers).map(([, users]) => colorsOf(users));
  const colorOf = new Map(
    colors.flatMap(entry => entry.users.map(layer => [layer, entry] as const))
  );
  const plain = plainColors(layers, colors);

  const kinds = new Map(
    (['x', 'y'] as const).flatMap(name =>
      grouped(name, layers).flatMap(([, users]) => {
        const kind = mergedKind(users, name);
        return users.map(layer => [`${layer.id}/${name}`, kind] as const);
      })
    )
  );
  for (const layer of layers) {
    const { unit, id } = layer;
    const own = {
      x: kinds.get(`${id}/x`),
      y: kinds.get(`${id}/y`),
    };
    layer.orient = orientOf(unit, own);
    const color = colorOf.get(layer);
    const { order } = unit;
    const compare = compareBy(order);
    const places = new Map(
      order.length
        ? layer.tuples
            .toSorted(compare)
            .map((tuple, index) => [tuple, index] as const)
        : []
    );
    layer.marks = placeMarks(
      unit,
      layer.tuples,
      own,
      layer.orient,
      (channel, tuple) => category(layer, channel, tuple),
      tuple =>
        places.get(tuple) ??
        color?.rank(layer, tuple) ??
        // Labels without a color follow the marks they sit on.
        colors
          .find(({ users }) => users.some(user => user.cell === layer.cell))
          ?.rankOf(tuple.rows[0]) ??
        0
    );
  }
  if (!layers.some(layer => layer.marks.length))
    throw new Error('rows: the transforms and filters left nothing to draw.');

  const axes = new Map(
    (['x', 'y'] as const).flatMap(name =>
      grouped(name, layers).map(([scale, users]) => [
        `${name}:${scale}`,
        axisOf(name, users, kinds.get(`${users[0]?.id}/${name}`) ?? 'number'),
      ])
    )
  );
  const settings = settingScales();
  const rows = layers.flatMap(emit);
  if (rows.length > mostMarks)
    throw new Error(
      `rows: this draws ${rows.length} marks, more than a page can show. Aggregate or bin them, or keep at most ${mostMarks}.`
    );

  return {
    spec: {
      type: 'plot',
      views: cells.map((cell, index) => view(cell, index)),
      keys: [...colors.flatMap(color => color.key()), ...settings.keys()],
      ...columnsOf(rows),
    },
    rows,
  };

  // Views ----------------------------------------------------------------

  function evaluate(view: View, rows: readonly Row[]): Cell[] {
    const own = runTransforms(view.steps, view.data ?? rows, params);
    switch (view.kind) {
      case 'unit': {
        ids += 1;
        return [
          {
            title: undefined,
            x: 0,
            y: 0,
            width: 1,
            height: 1,
            layers: [{ unit: view, rows: own, end: false, apart: {} }],
            scales: Object.fromEntries(scaled.map(name => [name, String(ids)])),
            own: new Set(),
          },
        ];
      }
      case 'layer': {
        const children = view.children.flatMap(child => {
          const [cell, ...more] = evaluate(child, own);
          if (!cell || more.length)
            throw new Error(
              `${child.path || 'layer'}: a layer holds marks, not several views.`
            );
          return cell;
        });
        const [first] = children;
        if (!first) return [];
        const layers = children.flatMap((cell, index) =>
          cell.layers.map(layer => ({
            ...layer,
            end: layer.end || (view.resolve.y === 'independent' && index === 1),
            apart: Object.fromEntries(
              scaled.flatMap(name => {
                const inner = layer.apart[name] ?? '';
                return view.resolve[name] === 'independent' && name !== 'y'
                  ? [[name, `${index}/${inner}`]]
                  : inner
                    ? [[name, inner]]
                    : [];
              })
            ),
          }))
        );
        return [{ ...first, layers }];
      }
      case 'concat': {
        const { children, titles } = view;
        const parts = children.map((child, index) => {
          const cells = evaluate(child, own);
          const title = titles[index];
          return title && cells.length === 1
            ? cells.map(cell => ({ ...cell, title }))
            : cells;
        });
        return arrange(
          share(parts, view.resolve, name => name !== 'x' && name !== 'y'),
          view.columns ?? columnsFor(parts.length)
        );
      }
      case 'facet': {
        const { row, column, facet } = view;
        const [down, across] = [groupsOf(row, own), groupsOf(column, own)];
        const wrapped = facet && groupsOf(facet, own);
        const groups = wrapped
          ? wrapped.map(group => ({ ...group, place: undefined }))
          : down.flatMap((first, y) =>
              across.flatMap((second, x) => {
                const kept = new Set(second.rows);
                const rows = first.rows.filter(entry => kept.has(entry));
                return rows.length
                  ? {
                      title:
                        [first.title, second.title]
                          .filter(Boolean)
                          .join(' · ') || undefined,
                      rows,
                      place: { x, y },
                    }
                  : [];
              })
            );
        const parts = groups.map(group =>
          evaluate(view.child, group.rows).map(cell => ({
            ...cell,
            title: group.title,
          }))
        );
        const shared = share(parts, view.resolve, () => true);
        if (wrapped)
          return arrange(shared, view.columns ?? columnsFor(parts.length));
        return shared.flatMap((cells, index) =>
          cells.map(cell => ({ ...cell, ...groups[index]?.place }))
        );
      }
    }
  }

  function groupsOf(channel: Channel | undefined, rows: readonly Row[]) {
    if (!channel?.field) return [{ title: undefined, rows, value: undefined }];
    const { field, unit, bin, sort } = channel;
    const read = unit
      ? unitReader(unit, field, rows)
      : bin && !bin.binned
        ? binReader(bin, field, rows, params)
        : (row: Row): [unknown, unknown] => [
            channel.type === 'temporal'
              ? toDate(field.read(row))
              : (field.read(row) ?? null),
            undefined,
          ];
    const name = nameReader(channel, rows);
    if (rows.length && !rows.some(row => Object.hasOwn(row, field.column)))
      throw new Error(
        `${field.path}: the rows have no column named "${field.column}".`
      );
    const groups = groupRows(rows, row => keyOf(read(row)[0])).map(group => {
      const [value, end] = read(group[0] ?? {});
      return { title: name(value, end), rows: group as readonly Row[], value };
    });
    if (sort?.by === 'row') return groups;
    if (sort?.by === 'list') {
      const places = new Map(
        sort.values.map((value, index) => [keyOf(value), index])
      );
      function place(value: unknown) {
        return places.get(keyOf(value)) ?? Infinity;
      }
      return groups.toSorted((a, b) =>
        compareValues(place(a.value), place(b.value))
      );
    }
    const direction = sort && 'descending' in sort && sort.descending ? -1 : 1;
    if (sort?.by === 'field') {
      const { op, field: by } = sort;
      return groups.toSorted(
        (a, b) =>
          direction *
          compareValues(
            measure({ op, field: by }, a.rows),
            measure({ op, field: by }, b.rows)
          )
      );
    }
    return groups.toSorted(
      (a, b) => direction * compareValues(a.value, b.value)
    );
  }

  /** Name one scale for every view that shares it. */
  function share(
    parts: Cell[][],
    resolve: Resolve,
    byDefault: (name: string) => boolean
  ) {
    ids += 1;
    const id = String(ids);
    function mode(name: string) {
      return resolve[name] ?? (byDefault(name) ? 'shared' : 'independent');
    }
    return parts.map(cells =>
      cells.map(cell => ({
        ...cell,
        scales: Object.fromEntries(
          scaled.map(name => [
            name,
            mode(name) === 'shared' && !cell.own.has(name)
              ? id
              : cell.scales[name],
          ])
        ),
        own: new Set([
          ...cell.own,
          ...scaled.filter(name => mode(name) === 'independent'),
        ]),
      }))
    );
  }

  function view(cell: Cell, index: number) {
    const own = layers.filter(layer => layer.cell === cell);
    function axis(name: 'x' | 'y', end = false) {
      const user = own.find(
        layer =>
          layer.unit.channels[name] && (name === 'x' || layer.end === end)
      );
      return user && axes.get(`${name}:${scaleId(name, user)}`)?.spec;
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
      layers: own.map(layer => ({
        id: layer.id || String(index),
        mark: markOf(layer.unit.mark),
        ...(layer.orient === 'horizontal' && { orient: 'horizontal' }),
        ...(layer.end && { axis: 'end' }),
        anchor: layer.unit.options.anchor,
        placement: layer.unit.options.placement,
      })),
    };
  }

  // Scales ---------------------------------------------------------------

  function scaleId(name: string, layer: Drawn) {
    return `${layer.cell.scales[name]}/${layer.apart[name] ?? ''}${name === 'y' && layer.end ? '/end' : ''}`;
  }

  /** Layers that draw a channel on the same scale. */
  function grouped(name: ChannelName, from: readonly Drawn[]) {
    const groups = new Map<string, Drawn[]>();
    for (const layer of from) {
      if (!layer.unit.channels[name]) continue;
      const id = scaleId(name, layer);
      groups.set(id, [...(groups.get(id) ?? []), layer]);
    }
    return [...groups];
  }

  function category(layer: Drawn, channel: Channel, tuple: Tuple) {
    return categoryOf(channel, tuple, layer.names.get(channel) ?? String);
  }

  /** The branch of a channel this mark takes: a condition, or the rest. */
  function branchOf(channel: Channel, tuple: Tuple): Channel | undefined {
    for (const { test, channel: branch } of channel.conditions)
      if (test(tuple.datum, params)) return branch;
    return channel.field || channel.aggregate || channel.datum || channel.value
      ? channel
      : undefined;
  }

  /** Every value a channel puts on its scale. */
  function* scaledValues(name: ChannelName, users: readonly Drawn[]) {
    for (const layer of users) {
      const channel = layer.unit.channels[name];
      if (!channel) continue;
      for (const tuple of layer.tuples) {
        const branch = branchOf(channel, tuple);
        if (!branch || branch.value || branch.scale.raw) continue;
        yield {
          layer,
          channel: branch,
          tuple,
          value: tuple.values.get(branch),
        };
      }
    }
  }

  function mergedKind(users: readonly Drawn[], name: 'x' | 'y'): AxisKind {
    const kinds = new Set(
      users.flatMap(({ unit }) => {
        const channel = unit.channels[name];
        return channel && !channel.value ? [kindOf(channel)] : [];
      })
    );
    if (kinds.has('band')) return 'band';
    if (kinds.has('time')) {
      if (kinds.has('number'))
        throw new Error(
          `${users[0]?.unit.channels[name]?.path}: layers mix dates and numbers on one axis.`
        );
      return 'time';
    }
    return 'number';
  }

  /** Categories in the order the first sorted channel gives them. */
  function orderKeys(
    name: ChannelName,
    users: readonly Drawn[],
    entries: Map<string, { value: unknown; layer: Drawn; channel: Channel }>
  ): string[] {
    const list = users
      .map(layer => layer.unit.channels[name]?.scale.domain)
      .find(domain => domain !== undefined);
    const keys = [...entries.keys()];
    const channels = users.flatMap(layer => {
      const channel = layer.unit.channels[name];
      return channel ? [{ layer, channel }] : [];
    });
    const lead = channels.find(({ channel }) => channel.sort) ?? channels[0];
    const sort = lead?.channel.sort;
    function texts(values: readonly unknown[]) {
      return values.map(value => {
        // Lists name values as the data holds them, or as they are labeled.
        const text = categoryText(value);
        const start = text.slice(0, 3).toLowerCase();
        return (
          keys.find(key => key === text) ??
          keys.find(key => {
            const entry = entries.get(key);
            return (
              keyOf(entry?.value) === keyOf(value) ||
              categoryText(entry?.value) === text ||
              // Months and weekdays also go by their full names.
              (entry?.channel.unit &&
                typeof value === 'string' &&
                key.toLowerCase() === start)
            );
          }) ??
          text
        );
      });
    }
    if (list) return texts(list);
    const byValue = keys.toSorted((a, b) =>
      compareValues(entries.get(a)?.value, entries.get(b)?.value)
    );
    if (!sort) return byValue;
    switch (sort.by) {
      case 'row':
        return keys;
      case 'value':
        return sort.descending ? byValue.toReversed() : byValue;
      case 'list': {
        const order = texts(sort.values);
        function place(key: string) {
          const index = order.indexOf(key);
          return index < 0 ? Infinity : index;
        }
        return byValue.toSorted((a, b) => compareValues(place(a), place(b)));
      }
      default: {
        const { layer, channel } = lead;
        const groups = new Map<string, Tuple[]>();
        for (const tuple of layer.tuples) {
          const key = category(layer, channel, tuple);
          groups.set(key, [...(groups.get(key) ?? []), tuple]);
        }
        const totals = new Map(
          [...groups].map(([key, tuples]) => {
            if (sort.by === 'field')
              return [
                key,
                measure(
                  { op: sort.op, field: sort.field },
                  tuples.flatMap(tuple => tuple.rows)
                ),
              ];
            const by = layer.unit.channels[sort.channel];
            if (!by) return [key, null];
            const values = tuples.flatMap(
              tuple => numberAt(tuple.values.get(by)) ?? []
            );
            const stacked =
              (sort.channel === 'x' || sort.channel === 'y') &&
              stackOf(layer.unit, sort.channel);
            return [
              key,
              values.length ? (stacked ? sum(values) : low(values)) : null,
            ];
          })
        );
        return byValue.toSorted(
          (a, b) =>
            compareValues(totals.get(a), totals.get(b)) *
            (sort.descending ? -1 : 1)
        );
      }
    }
  }

  function axisOf(name: 'x' | 'y', users: readonly Drawn[], kind: AxisKind) {
    const channels = users.flatMap(layer => {
      const channel = layer.unit.channels[name];
      return channel ? [{ layer, channel }] : [];
    });
    const label = axisLabel(channels, kind);
    const lead =
      channels.find(({ channel }) => channel.guide.format)?.channel ??
      channels[0]?.channel;
    const hidden = channels.every(({ channel }) => channel.guide.hidden);
    const shared = { label, ...(hidden && { hidden }) };
    const marks = users.flatMap(layer => layer.marks);
    const values = channels.find(({ channel }) => channel.guide.values)?.channel
      .guide.values;
    const rename = channels.find(({ channel }) => channel.guide.label)?.channel
      .guide.label;

    function tick(value: Place, text: string, index: number) {
      const written = rename
        ? rawText(rename({ value, label: text, index }, params) ?? '').trim()
        : text;
      return { value, label: written };
    }

    if (kind === 'band') {
      const entries = new Map<
        string,
        { value: unknown; layer: Drawn; channel: Channel }
      >();
      for (const { layer, channel } of channels) {
        if (channel.value) continue;
        const second = layer.unit.channels[`${name}2`];
        for (const tuple of layer.tuples)
          for (const own of second ? [channel, second] : [channel]) {
            const key = category(layer, own, tuple);
            if (!entries.has(key))
              entries.set(key, {
                value: tuple.values.get(own),
                layer,
                channel: own,
              });
          }
      }
      const order = orderKeys(name, users, entries);
      const domain = channels.some(({ channel }) => channel.scale.reverse)
        ? order.toReversed()
        : order;
      const shown = values && new Set(values.map(categoryText));
      const format = lead?.guide.format;
      const custom = shown || rename || format;
      return {
        kind,
        domain,
        spec: {
          scale: 'band',
          domain,
          ...shared,
          ...(custom && {
            ticks: domain
              .filter(key => !shown || shown.has(key))
              .map((key, index) => {
                const entry = entries.get(key);
                const text =
                  entry && format && !entry.channel.unit && !entry.channel.bin
                    ? (entry.layer.names.get(entry.channel)?.(entry.value) ??
                      key)
                    : key;
                return tick(key, text, index);
              }),
          }),
        },
      };
    }

    const scales = channels.map(({ channel }) => channel.scale);
    const type = scales.map(scale => scale.type).find(Boolean);
    const shape: ScaleShape = {
      scale:
        kind === 'time'
          ? 'time'
          : ((type as ScaleType | undefined) ?? 'linear'),
      exponent: scales.map(scale => scale.exponent).find(Boolean),
      base: scales.map(scale => scale.base).find(Boolean),
      constant: scales.map(scale => scale.constant).find(Boolean),
    };
    const numbers = marks
      .flatMap(mark => [mark[name], mark[`${name}2`]])
      .filter(value => typeof value === 'number' && Number.isFinite(value))
      .map(Number);
    const logarithmic = shape.scale === 'log';
    if (logarithmic) {
      // A bar has no zero to start from here, so it starts at the axis.
      const positive = numbers.filter(value => value > 0);
      if (numbers.some(value => value < 0) || !positive.length)
        throw new Error(
          `${lead?.path}.scale.type: a log scale needs values above zero. Use "symlog", or filter them.`
        );
      numbers.splice(0, numbers.length, ...positive);
    }
    function find(key: 'domain' | 'union' | 'min' | 'max') {
      return scales.map(scale => scale[key]).find(value => value !== undefined);
    }
    const own = find('domain');
    const fixed = Array.isArray(own)
      ? own.map(value =>
          kind === 'time' ? toDate(value)?.getTime() : numberAt(value)
        )
      : undefined;
    if (fixed && (fixed.length < 2 || fixed.some(value => value === undefined)))
      throw new Error(
        `${lead?.path}.scale.domain: expected two ${kind === 'time' ? 'dates' : 'numbers'}.`
      );
    function bound(value: unknown) {
      return kind === 'time' ? toDate(value)?.getTime() : numberAt(value);
    }
    const extra = find('union');
    if (Array.isArray(extra))
      numbers.push(...extra.flatMap(value => bound(value) ?? []));
    const zero = channels.some(({ layer, channel }) =>
      startsAtZero(layer, channel, name)
    );
    if (kind === 'number' && !fixed && zero && !logarithmic) numbers.push(0);
    let from = fixed ? Number(fixed[0]) : low(numbers);
    let to = fixed ? Number(fixed.at(-1)) : high(numbers);
    if (!numbers.length && !fixed) [from, to] = [0, 1];
    if (kind === 'time' && from === to) {
      from -= 43_200_000;
      to += 43_200_000;
    }
    const [least, most] = [bound(find('min')), bound(find('max'))];
    from = least ?? from;
    to = most ?? to;
    const reversed =
      from > to !==
      (scales.some(scale => scale.reverse) ||
        channels.some(
          ({ channel }) =>
            channel.sort?.by === 'value' && channel.sort.descending
        ));
    const range = [Math.min(from, to), Math.max(from, to)] as const;
    const nice =
      !fixed &&
      least === undefined &&
      most === undefined &&
      scales.every(scale => scale.nice) &&
      !channels.some(({ channel }) => channel.bin);

    let domain: readonly [number, number] = range;
    let ticks: { value: Place; label: string }[] | undefined;
    if (kind === 'time') {
      const format = lead?.guide.format;
      if (format || values || rename) {
        const times =
          values?.flatMap(value => toDate(value)?.getTime() ?? []) ??
          // About as many as fit a card; the axis skips those that would touch.
          dateTicks(range, 480, text => text.length * 7).map(
            ({ time }) => time
          );
        ticks = times.map((time, index) =>
          tick(
            time,
            format ? format(new Date(time)) : dayName(new Date(time)),
            index
          )
        );
        ticks = ticks.filter(
          (entry, index) => entry.label !== ticks?.[index - 1]?.label
        );
      }
    } else {
      const found = scaleTicks(shape, range, { nice });
      ({ domain } = found);
      const at = values?.flatMap(value => numberAt(value) ?? []) ?? found.ticks;
      const share = channels.some(
        ({ layer }) =>
          layer.unit.channels[name]?.stack === 'normalize' &&
          stackOf(layer.unit, name) === 'normalize'
      );
      const format =
        lead?.guide.format ??
        axisValueFormatter(
          at.filter(value => shape.scale === 'linear' || value === high(at)),
          share ? { kind: 'ratio' } : undefined
        );
      const write =
        shape.scale === 'linear' || lead?.guide.format
          ? format
          : (value: number) => axisValueFormatter([value])(value);
      ticks = at.map((value, index) => tick(value, write(value), index));
    }
    return {
      kind,
      range: domain,
      spec: {
        scale: shape.scale,
        domain: reversed ? [domain[1], domain[0]] : [domain[0], domain[1]],
        ...(ticks && { ticks }),
        ...shared,
        exponent: shape.exponent,
        base: shape.base,
        constant: shape.constant,
      },
    };
  }

  function axisLabel(
    channels: readonly { layer: Drawn; channel: Channel }[],
    kind: AxisKind
  ) {
    const own = channels.filter(
      ({ layer, channel }) =>
        !channel.guide.hidden && !(layer.unit.mark === 'rule' && !channel.field)
    );
    const written = own.flatMap(({ channel }) => channel.title ?? []);
    if (written.length) return [...new Set(written)].join(', ');
    if (own.some(({ channel }) => channel.title === null)) return undefined;
    const measured = own.find(
      ({ channel }) => channel.field || channel.aggregate
    );
    // Categories and dates speak for themselves.
    return kind === 'number' ? measured?.channel.name : undefined;
  }

  function startsAtZero(layer: Drawn, channel: Channel, name: 'x' | 'y') {
    const { zero, domain } = channel.scale;
    if (zero !== undefined) return zero;
    const { mark, channels } = layer.unit;
    if (channel.bin || domain || channel.type !== 'quantitative') return false;
    const measured = layer.orient === 'vertical' ? 'y' : 'x';
    if (['bar', 'area', 'line', 'trail'].includes(mark))
      return name === measured && !channels[`${name}2`];
    return channel.field !== undefined;
  }

  // Colors ---------------------------------------------------------------

  function colorsOf(users: Drawn[]) {
    const entries = new Map<
      string,
      { value: unknown; layer: Drawn; channel: Channel }
    >();
    const numbers: number[] = [];
    let lead: Channel | undefined;
    for (const entry of scaledValues('color', users)) {
      const { layer, channel, tuple, value } = entry;
      if (!lead?.field) lead = channel;
      if (isDiscrete(channel)) {
        const key = category(layer, channel, tuple);
        if (!entries.has(key)) entries.set(key, entry);
      } else {
        const number = numberAt(value);
        if (number !== undefined) numbers.push(number);
        const end = numberAt(tuple.ends.get(channel));
        if (end !== undefined) numbers.push(end);
      }
    }
    const discrete = entries.size > 0;
    const keys = discrete ? orderKeys('color', users, entries) : [];
    const places = new Map(keys.map((key, index) => [key, index]));
    const scale = lead?.scale;
    const domain =
      scale?.domain?.flatMap(value =>
        lead?.type === 'temporal'
          ? (toDate(value)?.getTime() ?? [])
          : (numberAt(value) ?? [])
      ) ?? [];
    const breaks =
      discrete || !lead ? undefined : breaksOf(lead, numbers, domain);
    const range = [
      numberAt(scale?.min) ?? (domain.length ? low(domain) : low(numbers)),
      numberAt(scale?.max) ?? (domain.length ? high(domain) : high(numbers)),
    ] as const;
    const paint = colorScale({
      domain: breaks ? [0, Math.max(1, breaks.length)] : range,
      midpoint:
        breaks || !scale
          ? undefined
          : (scale.middle ?? (domain.length === 3 ? domain[1] : undefined)),
    });
    function name(channel: Channel) {
      return (
        users.map(layer => layer.names.get(channel)).find(Boolean) ?? String
      );
    }

    function classOf(value: number) {
      return breaks?.filter(edge => value >= edge).length ?? 0;
    }

    return {
      users,
      size: keys.length,
      field: lead?.field?.name,
      rank(layer: Drawn, tuple: Tuple) {
        const channel = layer.unit.channels.color;
        const branch = channel && branchOf(channel, tuple);
        return branch && isDiscrete(branch)
          ? (places.get(category(layer, branch, tuple)) ?? keys.length)
          : 0;
      },
      rankOf(row: Row | undefined) {
        const value = row && lead?.field?.read(row);
        return places.get(categoryText(value)) ?? keys.length;
      },
      paint(layer: Drawn, tuple: Tuple): { color?: string; group?: string } {
        const channel = layer.unit.channels.color;
        const branch = channel && branchOf(channel, tuple);
        if (!branch) return {};
        const value = tuple.values.get(branch);
        if (branch.value || branch.scale.raw) {
          const color = cssColor(value);
          return color ? { color } : {};
        }
        if (isDiscrete(branch)) {
          const key = category(layer, branch, tuple);
          const place = places.get(key);
          return place === undefined
            ? { color: 'var(--atbl-chart-other)', group: key }
            : { color: chartPaletteColor(place), group: key };
        }
        const number = numberAt(value);
        if (number === undefined) return { color: 'var(--atbl-chart-other)' };
        return { color: paint(breaks ? classOf(number) : number) };
      },
      key(): object[] {
        if (
          !lead ||
          users.every(({ unit }) => unit.channels.color?.guide.hidden)
        )
          return [];
        const { title } = lead;
        if (discrete) {
          // Labels under the axis already name its own categories.
          const shown = users.some(
            ({ unit }) =>
              unit.channels.x?.field?.name !== lead.field?.name &&
              unit.channels.y?.field?.name !== lead.field?.name
          );
          return shown
            ? [
                {
                  label: title ?? undefined,
                  items: keys.map((key, index) => ({
                    label: labelOf(entries.get(key), key),
                    color: chartPaletteColor(index),
                    group: key,
                  })),
                },
              ]
            : [];
        }
        if (!numbers.length) return [];
        const write = name(lead);
        function text(value: number) {
          return write(lead?.type === 'temporal' ? new Date(value) : value);
        }
        const label = title === null ? undefined : (title ?? lead.name);
        if (breaks) {
          const count = breaks.length + 1;
          return [
            {
              label,
              items: Array.from({ length: count }, (_, index) => ({
                label:
                  index === 0
                    ? `< ${text(breaks[0] ?? 0)}`
                    : index === count - 1
                      ? `≥ ${text(breaks.at(-1) ?? 0)}`
                      : `${text(breaks[index - 1] ?? 0)}–${text(breaks[index] ?? 0)}`,
                color: paint(index),
              })),
            },
          ];
        }
        return [
          {
            label,
            ramp: {
              colors: Array.from({ length: 9 }, (_, index) =>
                paint(range[0] + ((range[1] - range[0]) * index) / 8)
              ),
              low: text(range[0]),
              high: text(range[1]),
            },
          },
        ];
      },
    };
  }

  function labelOf(
    entry: { value: unknown; layer: Drawn; channel: Channel } | undefined,
    key: string
  ) {
    return entry?.channel.guide.format
      ? (entry.layer.names.get(entry.channel)?.(entry.value) ?? key)
      : key;
  }

  /** Where a color scale with a few steps changes color. */
  function breaksOf(
    channel: Channel,
    numbers: readonly number[],
    domain: readonly number[]
  ): number[] | undefined {
    const { type, count } = channel.scale;
    if (type === 'threshold') {
      if (!domain.length)
        throw new Error(
          `${channel.path}.scale.domain: a threshold scale needs its thresholds.`
        );
      return sorted(domain);
    }
    const steps = Array.from({ length: count - 1 }, (_, i) => (i + 1) / count);
    if (type === 'quantile')
      return steps.map(share => quantile(sorted(numbers), share));
    if (type === 'quantize') {
      const [from, to] = [
        domain[0] ?? low(numbers),
        domain.at(-1) ?? high(numbers),
      ];
      return steps.map(share => from + (to - from) * share);
    }
    if (channel.bin && !channel.bin.binned) {
      const edges = [...new Set(numbers)].toSorted((a, b) => a - b);
      return edges.slice(1, -1);
    }
    return undefined;
  }

  /** Colors for layers without data on color, apart where the spec sets them apart. */
  function plainColors(
    from: readonly Drawn[],
    known: readonly { users: Drawn[]; size: number }[]
  ) {
    const slots = new Map<Drawn, string | undefined>();
    for (const cell of new Set(from.map(layer => layer.cell))) {
      const own = from.filter(layer => layer.cell === cell);
      const taken = Math.max(
        0,
        ...known
          .filter(({ users }) => users.some(layer => own.includes(layer)))
          .map(({ size }) => size)
      );
      const names: string[] = [];
      for (const layer of own) {
        const { mark, options } = layer.unit;
        const neutral =
          mark === 'text' ||
          options.part === 'whisker' ||
          (mark === 'rule' && isConstant(layer)) ||
          (mark === 'rule' && taken > 0) ||
          (mark === 'tick' && own.length > 1 && options.part !== undefined);
        if (options.part === 'median') slots.set(layer, 'var(--atbl-surface)');
        if (neutral) continue;
        const name = options.color ?? '';
        if (!names.includes(name)) names.push(name);
        slots.set(layer, chartPaletteColor(taken + names.indexOf(name)));
      }
    }
    return slots;
  }

  // Sizes, shapes, dashes, opacity ---------------------------------------

  function settingScales() {
    const keys: object[] = [];
    const read = new Map<
      string,
      (layer: Drawn, tuple: Tuple) => number | string | undefined
    >();
    for (const name of [
      'size',
      'strokeWidth',
      'opacity',
      'shape',
      'strokeDash',
      'angle',
      'radius',
    ] as const)
      for (const [, users] of grouped(name, layers)) {
        const scale = settingScale(name, users);
        for (const layer of users) read.set(`${layer.id}/${name}`, scale.read);
        if (scale.key) keys.push(scale.key);
      }
    return {
      keys: () => keys,
      read: (name: string, layer: Drawn, tuple: Tuple) =>
        read.get(`${layer.id}/${name}`)?.(layer, tuple),
    };
  }

  function settingScale(name: ChannelName, users: readonly Drawn[]) {
    const entries = new Map<
      string,
      { value: unknown; layer: Drawn; channel: Channel }
    >();
    const numbers: number[] = [];
    let lead: Channel | undefined;
    for (const entry of scaledValues(name, users)) {
      lead ??= entry.channel;
      if (isDiscrete(entry.channel)) {
        const key = category(entry.layer, entry.channel, entry.tuple);
        if (!entries.has(key)) entries.set(key, entry);
      } else {
        const number = numberAt(entry.value);
        if (number !== undefined) numbers.push(number);
      }
    }
    const order = orderKeys(name, users, entries);
    const places = new Map(order.map((key, index) => [key, index]));
    const scale = lead?.scale;
    const own = scale?.domain?.flatMap(value => numberAt(value) ?? []);
    const fromZero =
      scale?.zero ??
      (name === 'size' || name === 'strokeWidth' || name === 'radius');
    const range = [
      own?.[0] ?? (fromZero ? Math.min(0, low(numbers)) : low(numbers)),
      own?.at(-1) ?? high(numbers),
    ] as const;
    const known = scaleTypeOf(scale?.type);
    const share = shareIn({ scale: known, exponent: scale?.exponent }, range);
    const mark = users[0]?.unit.mark ?? 'point';

    function at(share: number, mark: string): number | string {
      const inside = Math.max(0, Math.min(1, share));
      switch (name) {
        case 'opacity':
          return 0.25 + 0.75 * inside;
        case 'angle':
          return 360 * inside;
        case 'radius':
          return Math.sqrt(inside);
        default:
          if (mark === 'text') return 11 + 17 * inside;
          if (mark === 'line' || mark === 'rule' || name === 'strokeWidth')
            return 1 + 5 * inside;
          if (mark === 'trail') return 0.5 + 9.5 * inside;
          // Areas, not radii, are in proportion to the values.
          return Math.max(2, 16 * Math.sqrt(inside));
      }
    }
    function forPlace(place: number, mark: string) {
      if (name === 'shape') return shapes[place % shapes.length];
      if (name === 'strokeDash') return dashes[place % dashes.length];
      if (name === 'radius') return (place + 1) / order.length;
      return at((place + 1) / order.length, mark);
    }

    function read(layer: Drawn, tuple: Tuple) {
      const channel = layer.unit.channels[name];
      const branch = channel && branchOf(channel, tuple);
      if (!branch) return undefined;
      const value = tuple.values.get(branch);
      if (branch.value || branch.scale.raw)
        return constant(value, layer.unit.mark);
      if (isDiscrete(branch))
        return forPlace(
          places.get(category(layer, branch, tuple)) ?? order.length,
          layer.unit.mark
        );
      const number = numberAt(value);
      return number === undefined
        ? undefined
        : at(share(number), layer.unit.mark);
    }

    function constant(value: unknown, mark: string) {
      if (name === 'shape') return shapes.find(shape => shape === value);
      if (name === 'strokeDash')
        return Array.isArray(value) ? value.map(Number).join(' ') : undefined;
      const number = numberAt(value);
      if (number === undefined) return undefined;
      if (name === 'opacity') return Math.max(0, Math.min(1, number));
      if (name === 'radius') return undefined;
      return name === 'size' &&
        !['text', 'line', 'rule', 'trail'].includes(mark)
        ? Math.sqrt(Math.max(0, number) / Math.PI)
        : number;
    }

    function key() {
      if (
        !lead ||
        lead.guide.hidden ||
        name === 'angle' ||
        name === 'radius' ||
        // The color key already names the same values.
        users.every(
          ({ unit }) =>
            name === 'opacity' &&
            unit.channels.color?.field?.name === lead.field?.name
        )
      )
        return undefined;
      const label = lead.title === null ? undefined : (lead.title ?? lead.name);
      const property =
        name === 'strokeDash' ? 'dash' : name === 'strokeWidth' ? 'size' : name;
      if (order.length) {
        const colored = colors.find(
          color =>
            color.field === lead.field?.name &&
            color.users.some(user => users.includes(user))
        );
        return {
          label: lead.title ?? undefined,
          items: order.map((key, place) => ({
            label: labelOf(entries.get(key), key),
            [property]: forPlace(place, mark),
            ...(colored && { color: chartPaletteColor(place), group: key }),
          })),
        };
      }
      if (!numbers.length) return undefined;
      const write = users.map(layer => layer.names.get(lead)).find(Boolean);
      const { ticks } = scaleTicks(
        { scale: 'linear' },
        [Math.min(...range), Math.max(...range)],
        { count: 3 }
      );
      return {
        label,
        items: ticks
          .filter(value => value !== 0 || !fromZero)
          .filter(value => share(value) <= 1.001)
          .map(value => ({
            label:
              write?.(lead.type === 'temporal' ? new Date(value) : value) ??
              plainNumber(value),
            [property]: at(share(value), mark),
          })),
      };
    }

    const found = key();
    // One key for shapes or dashes that repeat the colors.
    if (found && 'items' in found && found.items.some(item => 'group' in item))
      for (const color of colors)
        if (color.field === lead?.field?.name) color.key = () => [];
    return { read, key: found };
  }

  // Marks ----------------------------------------------------------------

  /** Places inside a category's band, for `xOffset` and `yOffset`. */
  function offsetReader(layer: Drawn, name: 'xOffset' | 'yOffset') {
    const channel = layer.unit.channels[name];
    if (!channel || channel.value) return undefined;
    if (!isDiscrete(channel)) {
      const numbers = layer.tuples.flatMap(
        tuple => numberAt(tuple.values.get(channel)) ?? []
      );
      const range = [low(numbers), high(numbers)] as const;
      const share = shareIn({ scale: 'linear' }, range);
      return (tuple: Tuple) => ({
        start: share(numberAt(tuple.values.get(channel)) ?? range[0]),
        span: 0,
      });
    }
    const entries = new Map(
      layer.tuples.map(tuple => [
        category(layer, channel, tuple),
        { value: tuple.values.get(channel), layer, channel },
      ])
    );
    const color = layer.unit.channels.color;
    const order =
      color?.field?.name === channel.field?.name && !channel.sort && color
        ? orderKeys('color', [layer], entries)
        : orderKeys(name, [layer], entries);
    return (tuple: Tuple) => ({
      start:
        Math.max(0, order.indexOf(category(layer, channel, tuple))) /
        order.length,
      span: 1 / order.length,
    });
  }

  function emit(layer: Drawn): Row[] {
    const { unit, id, orient } = layer;
    const { channels, options } = unit;
    const color = colorOf.get(layer);
    const [offsetX, offsetY] = [
      offsetReader(layer, 'xOffset'),
      offsetReader(layer, 'yOffset'),
    ];
    const joined = ['line', 'area', 'trail'].includes(unit.mark);
    const series = splitters(unit);
    const along = orient === 'vertical' ? 'x' : 'y';
    const place = channels[along];
    const axis = place && axes.get(`${along}:${scaleId(along, layer)}`);
    // Text beside marks repeats them, but on its own it is what people read.
    const inert =
      isInert(layer) &&
      layers.some(other => other.cell === layer.cell && !isInert(other));
    const read = readingOf(layer);

    function edge(name: 'x' | 'y', value: Place | undefined) {
      if (typeof value !== 'number') return value;
      const range = axes.get(`${name}:${scaleId(name, layer)}`)?.range;
      if (!range) return value;
      if (value === Infinity) return range[1];
      if (value === -Infinity) return range[0];
      const log = channels[name]?.scale.type === 'log';
      return log && value <= 0 ? range[0] : value;
    }

    const compare = unit.order.length
      ? (a: Mark, b: Mark) => compareBy(unit.order)(a.tuple, b.tuple)
      : (a: Mark, b: Mark) => {
          const [first, second] = [a[along], b[along]];
          return axis?.domain
            ? axis.domain.indexOf(String(first)) -
                axis.domain.indexOf(String(second))
            : Number(first) - Number(second);
        };
    const marks = joined ? layer.marks.toSorted(compare) : layer.marks;

    return marks.flatMap((mark, index): Row[] => {
      const { tuple } = mark;
      const [x, x2, y, y2] = [
        edge('x', mark.x),
        edge('x', mark.x2),
        edge('y', mark.y),
        edge('y', mark.y2),
      ];
      const missing =
        (channels.x && x === undefined) || (channels.y && y === undefined);
      if (missing && !joined) return [];
      const paint = color?.paint(layer, tuple) ?? {};
      const text = textOf(layer, tuple);
      if (unit.mark === 'text' && !text) return [];
      const image = channels.url
        ? imageAddress(tuple.values.get(channels.url))
        : imageAddress(options.url);
      if (unit.mark === 'image' && !image) return [];
      const { label, reading } =
        missing || tuple.filler || inert
          ? { label: undefined, reading: undefined }
          : read(tuple, index);
      const [inX, inY] = [offsetX?.(tuple), offsetY?.(tuple)];
      const size =
        settings.read('size', layer, tuple) ??
        settings.read('strokeWidth', layer, tuple);
      return [
        clear({
          layer: id,
          label,
          reading,
          group: paint.group,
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
          ...radii(layer, tuple),
          color: paint.color ?? plain.get(layer),
          size,
          opacity:
            settings.read('opacity', layer, tuple) ??
            ((unit.mark === 'area' && (channels.x2 || channels.y2)) ||
            // A region behind the data.
            (unit.mark === 'rect' && isConstant(layer))
              ? 0.25
              : undefined),
          shape:
            settings.read('shape', layer, tuple) ??
            (unit.mark === 'square' ? 'square' : undefined),
          dash: settings.read('strokeDash', layer, tuple),
          angle: settings.read('angle', layer, tuple),
          text,
          image: unit.mark === 'image' ? image : undefined,
          href: channels.href
            ? linkAddress(tuple.values.get(channels.href))
            : undefined,
        }),
      ];
    });
  }

  function radii(layer: Drawn, tuple: Tuple) {
    const { radius, radius2, theta } = layer.unit.channels;
    if (!radius && !theta && layer.unit.mark !== 'arc') return {};
    const outer = settings.read('radius', layer, tuple);
    if (!radius || typeof outer !== 'number') return { radius: 0, radius2: 1 };
    if (isDiscrete(radius)) {
      const rings = new Set(
        layer.tuples.map(entry => category(layer, radius, entry))
      ).size;
      return { radius: outer - 1 / rings, radius2: outer };
    }
    const inner = radius2 && numberAt(tuple.values.get(radius2));
    const most = high(
      layer.tuples.flatMap(entry => numberAt(entry.values.get(radius)) ?? [])
    );
    return {
      radius: inner === undefined ? 0 : Math.sqrt(Math.max(0, inner / most)),
      radius2: outer,
    };
  }

  function textOf(layer: Drawn, tuple: Tuple): string | undefined {
    const { mark, channels, options } = layer.unit;
    if (mark === 'rule') {
      // A line at a constant says what it marks.
      const named = [channels.y, channels.x].find(
        channel => channel && !channel.field && channel.title
      );
      return isConstant(layer) ? (named?.title ?? undefined) : undefined;
    }
    if (mark !== 'text') return undefined;
    const channel = channels.text;
    const branch = channel && branchOf(channel, tuple);
    if (!branch) return options.text;
    const value = tuple.values.get(branch);
    if (value === null || value === undefined) return undefined;
    const format = branch.guide.format ?? channel.guide.format;
    if (Array.isArray(value)) return value.map(String).join(' ');
    return format
      ? format(value)
      : (layer.names.get(branch)?.(value, tuple.ends.get(branch)) ??
          categoryText(value));
  }

  /** A mark's name and values, from its tooltip or from every channel. */
  function readingOf(layer: Drawn) {
    const { unit } = layer;
    const { channels } = unit;
    const described = unit.tooltip ?? [
      ...(
        [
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
        ] as const
      ).flatMap(name => channels[name] ?? []),
      ...unit.detail,
    ];
    return (tuple: Tuple, index: number) => {
      const lines = new Map<
        string,
        { text: string; names: boolean; leads: boolean }
      >();
      for (const channel of described) {
        if (!channel.field && !channel.aggregate) continue;
        const title = channel.title ?? channel.name;
        if (lines.has(title)) continue;
        const value = tuple.values.get(channel);
        lines.set(title, {
          text:
            value === null || value === undefined
              ? '—'
              : (layer.names.get(channel)?.(value, tuple.ends.get(channel)) ??
                categoryText(value)),
          names:
            channel.type !== 'quantitative' ||
            (channel.bin !== undefined && !channel.aggregate),
          // A category's own row or column names it better than a date does.
          leads:
            (channel === channels.x || channel === channels.y) &&
            (channel.type === 'nominal' || channel.type === 'ordinal'),
        });
      }
      const described_ = channels.description
        ? categoryText(tuple.values.get(channels.description))
        : undefined;
      const named =
        [...lines].find(([, line]) => line.leads) ??
        [...lines].find(([, line]) => line.names);
      if (named && !described_) lines.delete(named[0]);
      const [only] = lines;
      const label =
        described_ ??
        named?.[1].text ??
        (tuple.rows.length === 1 || !only ? `Row ${index + 1}` : only[0]);
      return {
        label: label.trim() ? label : '(blank)',
        reading: [...lines]
          .map(([title, { text }]) => `${title}: ${text}`)
          .join('\n'),
      };
    };
  }
}

/** Marks that repeat what others say, or only guide the eye. */
function isInert(layer: Drawn) {
  const { mark, options } = layer.unit;
  return (
    mark === 'text' ||
    options.part === 'median' ||
    options.part === 'whisker' ||
    isConstant(layer)
  );
}

function isConstant({ unit }: Drawn) {
  return !channelsOf(unit).some(channel => channel.field || channel.aggregate);
}

function markOf(mark: UnitView['mark']) {
  if (mark === 'rect') return 'bar';
  return mark === 'circle' || mark === 'square' ? 'point' : mark;
}

function scaleTypeOf(type: string | undefined): ScaleType {
  return type === 'log' ||
    type === 'pow' ||
    type === 'sqrt' ||
    type === 'symlog'
    ? type
    : 'linear';
}

/** Lay parts out in rows, each as wide and tall as the largest needs. */
function arrange(parts: Cell[][], columns: number): Cell[] {
  const sizes = parts.map(cells => ({
    width: Math.max(1, ...cells.map(cell => cell.x + cell.width)),
    height: Math.max(1, ...cells.map(cell => cell.y + cell.height)),
  }));
  const width = sizes.map(size => size.width).reduce(leastCommon, 1);
  const height = sizes.map(size => size.height).reduce(leastCommon, 1);
  return parts.flatMap((cells, index) => {
    const size = sizes[index] ?? { width: 1, height: 1 };
    const [across, down] = [width / size.width, height / size.height];
    return cells.map(cell => ({
      ...cell,
      x: (index % columns) * width + cell.x * across,
      y: Math.floor(index / columns) * height + cell.y * down,
      width: cell.width * across,
      height: cell.height * down,
    }));
  });
}

function leastCommon(a: number, b: number) {
  let [high, low] = [a, b];
  while (low) [high, low] = [low, high % low];
  return (a * b) / high;
}

function columnsFor(count: number) {
  return count <= 3 ? count : count === 4 ? 2 : 3;
}

/** A color from data or a condition; anything else could carry other CSS. */
function cssColor(value: unknown) {
  return typeof value === 'string' &&
    /^(?:#[\da-f]{3,8}|[a-z]{3,24}|(?:rgb|hsl|lab|lch|oklab|oklch)a?\([\d\s.,%/a-z+-]+\))$/i.test(
      value
    )
    ? value
    : undefined;
}

function clear(row: Row): Row {
  return Object.fromEntries(
    Object.entries(row).filter(([, value]) => value !== undefined)
  );
}

/** Name the columns that some row fills. */
function columnsOf(rows: readonly Row[]) {
  const names = new Set(rows.flatMap(row => Object.keys(row)));
  return Object.fromEntries([...names].map(name => [name, name]));
}
