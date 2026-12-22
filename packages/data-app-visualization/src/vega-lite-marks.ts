import {
  categoryText,
  compareValues,
  dateIn,
  groupRows,
  numberIn,
  requireColumns,
  type Row,
} from './vega-lite-data.ts';
import { dateText, toDate, unitLabel } from './vega-lite-dates.ts';
import { datePattern, plainNumber } from './vega-lite-format.ts';
import type { Params } from './vega-lite-report.ts';
import { additive, keyOf, low } from './vega-lite-statistics.ts';
import {
  binReader,
  clean,
  impute,
  measure,
  stackRows,
  unitIn,
  unitReader,
} from './vega-lite-transform.ts';
import type { Channel, UnitView } from './vega-lite-view.ts';

// Turns a unit's rows into marks: their values, then their places.

/** One mark's data: a row, or the group of rows an aggregate reduces. */
export type Tuple = {
  datum: Row;
  rows: readonly Row[];
  values: Map<Channel, unknown>;
  /** Where a value's bin or time unit ends. */
  ends: Map<Channel, unknown>;
  /** Fills a gap in a stack, and has nothing to read. */
  filler?: boolean;
};
export type Place = number | string;
export type AxisKind = 'band' | 'number' | 'time';
export type Mark = {
  tuple: Tuple;
  x?: Place | undefined;
  x2?: Place | undefined;
  y?: Place | undefined;
  y2?: Place | undefined;
  theta?: number | undefined;
  theta2?: number | undefined;
};

export function channelsOf(unit: UnitView): Channel[] {
  const own = [
    ...Object.values(unit.channels),
    ...unit.detail,
    ...unit.order,
    ...(unit.tooltip ?? []),
  ];
  return own.flatMap(channel => [
    channel,
    ...channel.conditions.map(({ channel }) => channel),
  ]);
}

export function kindOf(channel: Channel): AxisKind {
  if (channel.scale.type === 'band') return 'band';
  if (channel.type === 'quantitative') return 'number';
  return channel.type === 'temporal' ? 'time' : 'band';
}

export function isDiscrete(channel: Channel) {
  return kindOf(channel) === 'band';
}

/** Channels that split a layer into series, by a field that is no measure. */
export function splitters(unit: UnitView): Channel[] {
  const { color, shape, strokeDash, opacity, size, strokeWidth } =
    unit.channels;
  return [
    ...[color, shape, strokeDash, opacity, size, strokeWidth].filter(
      (channel): channel is Channel =>
        channel !== undefined &&
        !channel.aggregate &&
        (channel.field !== undefined || channel.datum !== undefined) &&
        isDiscrete(channel)
    ),
    ...unit.detail.filter(channel => !channel.aggregate),
  ];
}

/** The values each mark draws, after inline units, bins and aggregates. */
export function readTuples(
  unit: UnitView,
  given: readonly Row[],
  params: Params
): Tuple[] {
  const channels = channelsOf(unit);
  requireColumns(
    channels.flatMap(channel => [channel.field, channel.best]),
    given
  );
  const rows = imputeRows(unit, given);
  const readers = new Map(
    channels
      .filter(channel => !channel.aggregate)
      .map(channel => [channel, valueReader(channel, rows, params)])
  );
  const measures = channels.filter(channel => channel.aggregate);

  function tupleOf(group: readonly Row[], datum: Row): Tuple {
    const first = group[0] ?? {};
    const tuple: Tuple = {
      datum,
      rows: group,
      values: new Map(),
      ends: new Map(),
    };
    for (const [channel, read] of readers) {
      const [value, end] = read(first, datum);
      tuple.values.set(channel, value);
      if (end !== undefined) tuple.ends.set(channel, end);
    }
    for (const channel of measures) {
      const { aggregate: op, field, best } = channel;
      if (!op) continue;
      const value = measure({ op, field }, group);
      tuple.values.set(
        channel,
        best ? (value ? best.read(value as Row) : null) : value
      );
    }
    return tuple;
  }

  if (!measures.length) return rows.map(row => tupleOf([row], row));
  const dims = [...readers].filter(([channel]) => channel.field);
  if (!rows.length) return [];
  return groupRows(rows, row =>
    JSON.stringify(dims.map(([, read]) => keyOf(read(row, row)[0])))
  ).map(group => {
    // Named as Vega-Lite names them, for conditions that read them.
    const datum: Row = {};
    for (const [channel, read] of dims) {
      const { field, unit, bin } = channel;
      if (!field) continue;
      const [value] = read(group[0] ?? {}, {});
      const prefix =
        unit && 'unit' in unit ? `${unit.unit.name}_` : bin ? 'bin_' : '';
      datum[`${prefix}${field.name}`] = value;
      datum[field.name] ??= value;
    }
    for (const { aggregate: op, field } of measures)
      if (op)
        datum[op === 'count' ? '__count' : `${op}_${field?.name}`] = measure(
          { op, field },
          group
        );
    return tupleOf(group, datum);
  });
}

function imputeRows(unit: UnitView, rows: readonly Row[]): readonly Row[] {
  let result = rows;
  for (const [name, other] of [
    ['y', 'x'],
    ['x', 'y'],
  ] as const) {
    const channel = unit.channels[name];
    const key = unit.channels[other]?.field;
    if (!channel?.impute || !channel.field || !key) continue;
    result = impute(result, {
      ...channel.impute,
      field: channel.field,
      key,
      groupby: splitters(unit).flatMap(splitter => splitter.field ?? []),
    });
  }
  return result;
}

type Reader = (row: Row, datum: Row) => [value: unknown, end?: unknown];

function valueReader(
  channel: Channel,
  rows: readonly Row[],
  params: Params
): Reader {
  const { field, unit, bin } = channel;
  const constant = channel.datum ?? channel.value;
  if (!field)
    return (_, datum) => {
      const value = constant?.(datum, params);
      return [
        channel.type === 'temporal' && channel.datum
          ? (toDate(value) ?? value)
          : value,
      ];
    };
  if (unit) return unitReader(unit, field, rows);
  if (bin && !bin.binned) return binReader(bin, field, rows, params);
  if (channel.type === 'temporal') return row => [dateIn(field, row)];
  if (channel.type === 'quantitative') return row => [numberIn(field, row)];
  return row => [field.read(row) ?? null];
}

/** A value's name on an axis, in a legend, and in a reading. */
export function nameReader(channel: Channel, rows: readonly Row[]) {
  const { unit, field, guide } = channel;
  const label =
    unit && field && !guide.format
      ? unitLabel(unitIn(unit, field, rows))
      : undefined;
  return (value: unknown, end?: unknown): string => {
    if (value === null || value === undefined) return categoryText(null);
    if (guide.format && end === undefined) return guide.format(value);
    if (label && value instanceof Date) return label(value);
    if (guide.format && channel.unit) return guide.format(value);
    if (typeof value === 'number' && typeof end === 'number') {
      const write =
        guide.format ?? ((edge: unknown) => plainNumber(Number(edge)));
      return `${write(value)}${value < 0 ? ' to ' : '–'}${write(end)}`;
    }
    if (value instanceof Date) return dayName(value);
    if (typeof value === 'number' && channel.type === 'quantitative')
      return plainNumber(value);
    return categoryText(value);
  };
}

export function dayName(date: Date) {
  return datePattern(
    date.getTime() % 86_400_000 ? '%b %-d, %Y, %H:%M' : '%b %-d, %Y'
  )(date);
}

export const pixelHint =
  'positions in pixels do not fit every width. Use datum, 0, "width" or "height".';

/** A category's identity on a band: its name, or a date's own text. */
export function categoryOf(
  channel: Channel,
  tuple: Tuple,
  read: (value: unknown, end?: unknown) => string
): string {
  const value = tuple.values.get(channel);
  if (value instanceof Date && !channel.unit) return dateText(value);
  if (channel.guide.format && !channel.bin && !channel.unit)
    return categoryText(value);
  return read(value, tuple.ends.get(channel));
}

export function numberAt(value: unknown): number | undefined {
  if (value instanceof Date) return value.getTime();
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined;
}

// Places ------------------------------------------------------------------

type Kinds = { x: AxisKind | undefined; y: AxisKind | undefined };

/** The direction bars grow and lines fill. */
export function orientOf(
  { channels, options }: UnitView,
  kinds: Kinds
): 'horizontal' | 'vertical' {
  if (options.orient) return options.orient;
  const { x, y, x2, y2 } = channels;
  if (!x) return 'vertical';
  if (!y) return 'horizontal';
  const [across, up] = [
    kinds.x === 'number' && !x.bin,
    kinds.y === 'number' && !y.bin,
  ];
  if (across !== up) return across ? 'horizontal' : 'vertical';
  if (Boolean(x2) !== Boolean(y2)) return x2 ? 'horizontal' : 'vertical';
  if (across) return x.aggregate && !y.aggregate ? 'horizontal' : 'vertical';
  return kinds.y === 'band' && kinds.x !== 'band' ? 'horizontal' : 'vertical';
}

export type Placer = (channel: Channel, tuple: Tuple) => string;

/** Place every mark on the scales' own terms, before any pixels. */
export function placeMarks(
  unit: UnitView,
  tuples: readonly Tuple[],
  kinds: Kinds,
  orient: 'horizontal' | 'vertical',
  category: Placer,
  rank: (tuple: Tuple) => number
): Mark[] {
  const { mark, channels } = unit;
  if (channels.theta || channels.radius || mark === 'arc')
    return placeArcs(unit, tuples, category, rank);
  const [along, across] =
    orient === 'vertical' ? (['x', 'y'] as const) : (['y', 'x'] as const);
  const filled = mark === 'bar' || mark === 'area';

  function at(name: 'x' | 'y', tuple: Tuple): Pick<Mark, 'x' | 'x2'> {
    const channel = channels[name];
    const second = channels[`${name}2`];
    if (!channel) return {};
    if (kinds[name] === 'band') {
      for (const own of [channel, second])
        if (own?.value)
          throw new Error(
            `${own.path}.value: an axis of categories has no place for this. Use datum with a category.`
          );
      const start = category(channel, tuple);
      return second ? { x: start, x2: category(second, tuple) } : { x: start };
    }
    const edge = edgeOf(channel, tuple);
    if (second)
      return {
        x: edge ?? numberAt(tuple.values.get(channel)),
        x2: edgeOf(second, tuple) ?? numberAt(tuple.values.get(second)),
      };
    const value = edge ?? numberAt(tuple.values.get(channel));
    const end = numberAt(tuple.ends.get(channel));
    if (end !== undefined && value !== undefined)
      return mark === 'bar' || mark === 'rect'
        ? { x: value, x2: end }
        : // A point stands in the middle of its bin, and on its date.
          { x: channel.bin ? (value + end) / 2 : value };
    return { x: value };
  }

  const value = channels[across];
  // Other marks, such as labels, join a stack only when asked to.
  const length =
    kinds[across] === 'number' && value && (filled || Boolean(value.stack));
  const stacked = length ? stackOf(unit, across, along) : undefined;
  if (length && !channels[`${across}2`])
    checkOverlaps(unit, tuples, along, across, Boolean(stacked), category);

  const complete =
    stacked && mark === 'area'
      ? fillSeries(unit, tuples, along, across)
      : tuples;
  const place = channels[along];
  const spans =
    stacked && value
      ? stackRows(complete, {
          read: tuple => numberAt(tuple.values.get(value)) ?? 0,
          group: tuple =>
            JSON.stringify([
              place ? keyOf(tuple.values.get(place)) : '',
              ...offsets(unit, along).map(offset =>
                keyOf(tuple.values.get(offset))
              ),
            ]),
          offset: stacked,
          compare: (a, b) => rank(a) - rank(b),
        })
      : undefined;

  const placed = complete.map((tuple): Mark => {
    const result: Mark = { tuple };
    for (const name of ['x', 'y'] as const) {
      const { x: start, x2: end } = at(name, tuple);
      result[name] = start;
      if (end !== undefined) result[`${name}2`] = end;
    }
    if (length && !channels[`${across}2`]) {
      const span = spans?.get(tuple);
      const own = result[across];
      if (span && !filled)
        result[across] = value.centered ? (span[0] + span[1]) / 2 : span[1];
      else if (span) [result[`${across}2`], result[across]] = span;
      else if (own !== undefined && filled) result[`${across}2`] = 0;
    }
    return result;
  });
  // Bars at single points take the room up to their neighbors.
  if (
    (mark === 'bar' || mark === 'rect') &&
    place &&
    kinds[along] !== 'band' &&
    !channels[`${along}2`] &&
    !place.bin &&
    !place.unit
  )
    widen(placed, along, kinds[along]);
  return placed;

  function edgeOf(channel: Channel, tuple: Tuple) {
    // Vega-Lite's "width" and "height" name the plot's far edge.
    if (!channel.value) return undefined;
    const raw = tuple.values.get(channel);
    if (raw === 'width' || (raw === 0 && channel.path.includes('.y')))
      return Infinity;
    if (raw === 'height' || raw === 0) return -Infinity;
    throw new Error(`${channel.path}.value: ${pixelHint}`);
  }
}

function offsets({ channels }: UnitView, along: 'x' | 'y') {
  const offset = channels[`${along}Offset`];
  return offset ? [offset] : [];
}

/** How a unit's bars or areas stack along `across`, if they do. */
export function stackOf(
  unit: UnitView,
  across: 'x' | 'y' | 'theta',
  along?: 'x' | 'y'
) {
  const channel = unit.channels[across];
  if (!channel || channel.stack === false) return undefined;
  if (across !== 'theta' && unit.channels[`${across}2`]) return undefined;
  const beside = along ? offsets(unit, along)[0]?.field?.name : undefined;
  const split = splitters(unit).some(
    splitter => splitter.field && splitter.field.name !== beside
  );
  if (channel.stack) return channel.stack;
  if (!split && across !== 'theta') return undefined;
  if (channel.aggregate && !additive.has(channel.aggregate)) return undefined;
  const { type } = channel.scale;
  if (type && type !== 'linear') return undefined;
  return 'zero' as const;
}

/** Marks drawn over each other would hide a mistake in the query. */
function checkOverlaps(
  unit: UnitView,
  tuples: readonly Tuple[],
  along: 'x' | 'y',
  across: 'x' | 'y',
  stacked: boolean,
  category: Placer
) {
  const [place, value] = [unit.channels[along], unit.channels[across]];
  if (!place || !value?.field || value.aggregate || stacked) return;
  const seen = new Set<string>();
  const series = [...splitters(unit), ...offsets(unit, along)];
  for (const tuple of tuples) {
    const key = JSON.stringify(
      [place, ...series].map(channel => keyOf(tuple.values.get(channel)))
    );
    if (seen.has(key))
      throw new Error(
        `${value.path}: several rows share a mark for "${value.field.name}", such as at "${category(place, tuple)}". Add an aggregate, or group in SQL.`
      );
    seen.add(key);
  }
}

/** Give every series a value at every place, as a stack needs. */
function fillSeries(
  unit: UnitView,
  tuples: readonly Tuple[],
  along: 'x' | 'y',
  across: 'x' | 'y'
): Tuple[] {
  const [place, value] = [unit.channels[along], unit.channels[across]];
  if (!place || !value) return [...tuples];
  const series = splitters(unit);
  const places = new Map(
    tuples.map(tuple => [keyOf(tuple.values.get(place)), tuple])
  );
  return groupRows(tuples, tuple =>
    JSON.stringify(series.map(channel => keyOf(tuple.values.get(channel))))
  ).flatMap(group => {
    const present = new Set(group.map(tuple => keyOf(tuple.values.get(place))));
    const [first] = group;
    return [
      ...group,
      ...[...places]
        .filter(([key]) => first && !present.has(key))
        .map(([, other]) => ({
          ...(first as Tuple),
          filler: true,
          values: new Map([
            ...(first?.values ?? []),
            [place, other.values.get(place)],
            [value, 0],
          ]),
        })),
    ];
  });
}

function widen(
  marks: readonly Mark[],
  name: 'x' | 'y',
  kind: AxisKind | undefined
) {
  const places = [
    ...new Set(
      marks.map(mark => mark[name]).filter(value => typeof value === 'number')
    ),
  ].toSorted((a, b) => a - b);
  const gaps = places
    .slice(1)
    .map((place, index) => place - (places[index] ?? 0));
  const gap = gaps.length
    ? low(gaps)
    : kind === 'time'
      ? 86_400_000
      : Math.abs(places[0] ?? 0) / 10 || 1;
  for (const mark of marks) {
    const place = mark[name];
    if (typeof place !== 'number') continue;
    mark[name] = place - gap * 0.4;
    mark[`${name}2`] = place + gap * 0.4;
  }
}

function placeArcs(
  unit: UnitView,
  tuples: readonly Tuple[],
  category: Placer,
  rank: (tuple: Tuple) => number
): Mark[] {
  const { theta, theta2 } = unit.channels;
  if (!theta) return tuples.map(tuple => ({ tuple, theta: 0, theta2: 1 }));
  if (isDiscrete(theta)) {
    const keys = [...new Set(tuples.map(tuple => category(theta, tuple)))];
    return tuples.map(tuple => {
      const start = keys.indexOf(category(theta, tuple)) / keys.length;
      return { tuple, theta: start, theta2: start + 1 / keys.length };
    });
  }
  function read(channel: Channel, tuple: Tuple) {
    const value = numberAt(tuple.values.get(channel));
    if (value === undefined || value < 0)
      throw new Error(
        `${channel.path}: a part is ${value === undefined ? 'missing' : 'negative'}, which arcs cannot draw. Filter it in SQL.`
      );
    return value;
  }
  if (theta2) {
    const ends = tuples.flatMap(tuple => [
      read(theta, tuple),
      read(theta2, tuple),
    ]);
    const most = Math.max(...ends) || 1;
    return tuples.map((tuple, index) => ({
      tuple,
      theta: (ends[index * 2] ?? 0) / most,
      theta2: (ends[index * 2 + 1] ?? 0) / most,
    }));
  }
  const spans = stackRows(tuples, {
    read: tuple => read(theta, tuple),
    group: () => '',
    offset: 'normalize',
    compare: (a, b) => rank(a) - rank(b),
  });
  return tuples.map(tuple => {
    const [start, end] = spans.get(tuple) ?? [0, 0];
    return { tuple, theta: clean(start), theta2: clean(end) };
  });
}

/** Order tuples by their raw values. */
export function compareBy(channels: readonly Channel[]) {
  return (a: Tuple, b: Tuple) => {
    for (const channel of channels) {
      const order = compareValues(a.values.get(channel), b.values.get(channel));
      const descending =
        channel.sort?.by === 'value' && channel.sort.descending;
      if (order) return descending ? -order : order;
    }
    return 0;
  };
}
