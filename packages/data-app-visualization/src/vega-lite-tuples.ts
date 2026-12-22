import { binReader, unitIn, unitReader } from './vega-lite-bins.ts';
import type { Channel } from './vega-lite-channel.ts';
import {
  categoryText,
  compareValues,
  dateIn,
  groupBy,
  groupRows,
  keyOf,
  numberIn,
  requireColumns,
  type Row,
} from './vega-lite-data.ts';
import { dateText, toDate, unitLabel } from './vega-lite-dates.ts';
import { dateName, numberRange, plainNumber } from './vega-lite-format.ts';
import type { Params } from './vega-lite-report.ts';
import { low, sum } from './vega-lite-statistics.ts';
import { impute, measure } from './vega-lite-transform.ts';
import { channelsOf, type UnitView } from './vega-lite-view.ts';

// Turns a unit's rows into values, and names and orders their categories.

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

type Write = (value: unknown, end?: unknown) => string;
/** How a channel's values read, and what tells its categories apart. */
type Namer = { text: Write; key: Write };

/** A unit with the values its channels read from the rows. */
export type UnitData = {
  unit: UnitView;
  tuples: readonly Tuple[];
  names: ReadonlyMap<Channel, Namer>;
};

/** A channel, with the data it reads. */
export type Use = { data: UnitData; channel: Channel };
/** One value of a channel. */
export type Entry = Use & { tuple: Tuple };

export type AxisKind = 'band' | 'number' | 'time';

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
  const named = [color, shape, strokeDash, opacity, size, strokeWidth]
    .flatMap(channel => channel ?? [])
    .filter(channel => (channel.field || channel.datum) && isDiscrete(channel));
  return [...named, ...unit.detail].filter(channel => !channel.aggregate);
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
  if (channel.stack) return channel.stack;
  const beside = along && unit.channels[`${along}Offset`]?.field?.name;
  const split = splitters(unit).some(
    splitter => splitter.field && splitter.field.name !== beside
  );
  if (!split && across !== 'theta') return undefined;
  const { type } = channel.scale;
  return type && type !== 'linear' ? undefined : ('zero' as const);
}

/** Read what each mark draws, after inline units, bins and aggregates. */
export function readUnitData(
  unit: UnitView,
  given: readonly Row[],
  params: Params
): UnitData {
  const channels = channelsOf(unit);
  requireColumns(
    channels.flatMap(({ field, best, sort }) => [
      field,
      best,
      sort?.by === 'field' ? sort.field : undefined,
    ]),
    given
  );
  const rows = imputeRows(unit, given);
  return {
    unit,
    tuples: readTuples(channels, rows, params),
    names: new Map(channels.map(channel => [channel, namerOf(channel, given)])),
  };
}

function readTuples(
  channels: readonly Channel[],
  rows: readonly Row[],
  params: Params
): Tuple[] {
  const readers = channels
    .filter(channel => !channel.aggregate)
    .map(channel => [channel, valueReader(channel, rows, params)] as const);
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
  const dims = readers.filter(([channel]) => channel.field);
  return groupRows(rows, row =>
    JSON.stringify(dims.map(([, read]) => keyOf(read(row, row)[0])))
  ).map(group => {
    // Named as Vega-Lite names them, for conditions that read them.
    const datum: Row = {};
    for (const [{ field, unit, bin }, read] of dims) {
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
  const { field, unit, bin, type } = channel;
  if (!field)
    return (_, datum) => {
      const value = (channel.datum ?? channel.value)?.(datum, params);
      return [
        type === 'temporal' && channel.datum ? (toDate(value) ?? value) : value,
      ];
    };
  if (unit) return unitReader(unit, field, rows);
  if (bin && !bin.binned) return binReader(bin, field, rows, params);
  if (type === 'temporal') return row => [dateIn(field, row)];
  if (type === 'quantitative') return row => [numberIn(field, row)];
  return row => [field.read(row) ?? null];
}

function namerOf(channel: Channel, rows: readonly Row[]): Namer {
  const { unit, field, guide, type } = channel;
  const { format } = guide;
  const unitName =
    unit && field ? unitLabel(unitIn(unit, field, rows)) : undefined;

  function key(value: unknown, end?: unknown) {
    if (value instanceof Date)
      return unitName ? unitName(value) : dateText(value);
    return typeof value === 'number' && typeof end === 'number'
      ? numberRange(value, end)
      : categoryText(value);
  }
  function text(value: unknown, end?: unknown) {
    if (value === null || value === undefined) return categoryText(null);
    if (typeof value === 'number' && typeof end === 'number')
      return numberRange(value, end, format);
    if (format) return format(value);
    if (value instanceof Date && !unitName) return dateName(value);
    return typeof value === 'number' && type === 'quantitative'
      ? plainNumber(value)
      : key(value);
  }
  return { key, text };
}

/** The branch of a channel this mark takes: a condition, or the rest. */
export function branchOf(
  channel: Channel | undefined,
  tuple: Tuple,
  params: Params
): Channel | undefined {
  if (!channel) return undefined;
  const { conditions, field, aggregate, datum, value } = channel;
  const branch = conditions.find(({ test }) => test(tuple.datum, params));
  if (branch) return branch.channel;
  return field || aggregate || datum || value ? channel : undefined;
}

// Categories --------------------------------------------------------------

/** What tells the entry's category apart, whatever format it is shown in. */
export function categoryOf({ data, channel, tuple }: Entry): string {
  const [value, end] = [tuple.values.get(channel), tuple.ends.get(channel)];
  return data.names.get(channel)?.key(value, end) ?? categoryText(value);
}

/** The entry's value as an axis, a legend, or a reading shows it. */
export function textOf({ data, channel, tuple }: Entry): string {
  const [value, end] = [tuple.values.get(channel), tuple.ends.get(channel)];
  return data.names.get(channel)?.text(value, end) ?? categoryText(value);
}

/** A category's name, in the format the spec gives it. */
export function labelOf(entry: Entry | undefined, key: string) {
  return entry?.channel.guide.format ? textOf(entry) : key;
}

/** The first entry of each category, in the order they appear. */
export function categoriesOf(entries: Iterable<Entry>): Map<string, Entry> {
  const categories = new Map<string, Entry>();
  for (const entry of entries) {
    const key = categoryOf(entry);
    if (!categories.has(key)) categories.set(key, entry);
  }
  return categories;
}

export function* entriesOf(data: UnitData, channel: Channel): Generator<Entry> {
  for (const tuple of data.tuples) yield { data, channel, tuple };
}

/** Categories in the order that their first sorted channel gives them. A
 * scale's own domain also adds and leaves out categories. */
export function orderCategories(
  users: readonly Use[],
  categories: ReadonlyMap<string, Entry>
): string[] {
  const keys = [...categories.keys()];
  function valueOf(key: string) {
    const entry = categories.get(key);
    return entry?.tuple.values.get(entry.channel);
  }
  /** Lists name values as the data holds them, or as they are labeled. */
  function named(values: readonly unknown[]) {
    return values.map(value => {
      const text = categoryText(value);
      if (categories.has(text)) return text;
      const start = text.slice(0, 3).toLowerCase();
      const found = keys.find(
        key =>
          keyOf(valueOf(key)) === keyOf(value) ||
          categoryText(valueOf(key)) === text ||
          // Months and weekdays also go by their full names.
          (categories.get(key)?.channel.unit &&
            typeof value === 'string' &&
            key.toLowerCase() === start)
      );
      return found ?? text;
    });
  }
  const domain = users.find(({ channel }) => channel.scale.domain)?.channel
    .scale.domain;
  if (domain) return named(domain);

  const lead = users.find(({ channel }) => channel.sort) ?? users[0];
  const sort = lead?.channel.sort;
  if (sort?.by === 'row') return keys;
  const byValue = keys.toSorted((a, b) =>
    compareValues(valueOf(a), valueOf(b))
  );
  if (!lead || !sort) return byValue;
  switch (sort.by) {
    case 'value':
      return sort.descending ? byValue.toReversed() : byValue;
    case 'list': {
      const places = new Map(
        named(sort.values).map((key, index) => [key, index])
      );
      // As in Vega, the rest follow as they come.
      return keys.toSorted((a, b) =>
        compareValues(places.get(a) ?? Infinity, places.get(b) ?? Infinity)
      );
    }
    default: {
      const { data, channel } = lead;
      const totals = new Map(
        [...groupBy(entriesOf(data, channel), categoryOf)].map(
          ([key, entries]) => [key, rankOf(entries.map(({ tuple }) => tuple))]
        )
      );
      return byValue.toSorted(
        (a, b) =>
          compareValues(totals.get(a), totals.get(b)) *
          (sort.descending ? -1 : 1)
      );
    }
  }

  /** What a category measures: its whole stack, or its smallest mark. */
  function rankOf(tuples: readonly Tuple[]) {
    if (!lead || !sort) return null;
    if (sort.by === 'field')
      return measure(
        { op: sort.op, field: sort.field },
        tuples.flatMap(tuple => tuple.rows)
      );
    if (sort.by !== 'channel') return null;
    const { unit } = lead.data;
    const by = unit.channels[sort.channel];
    const values = tuples.flatMap(
      tuple => (by && numberAt(tuple.values.get(by))) ?? []
    );
    if (!values.length) return null;
    return (sort.channel === 'x' || sort.channel === 'y') &&
      stackOf(unit, sort.channel)
      ? sum(values)
      : low(values);
  }
}

/** Marks drawn over each other would hide a mistake in the query. */
export function overlapError(value: Channel, place: string) {
  return new Error(
    `${value.path}: several rows share a mark for "${value.field?.name}", such as at "${place}". Add an aggregate, or group in SQL.`
  );
}

export function numberAt(value: unknown): number | undefined {
  if (value instanceof Date) return value.getTime();
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined;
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
