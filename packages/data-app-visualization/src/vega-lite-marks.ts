import type { Channel } from './vega-lite-channel.ts';
import { groupRows, keyOf } from './vega-lite-data.ts';
import { dayLength } from './vega-lite-format.ts';
import { pixelHint } from './vega-lite-report.ts';
import { clean, high, low } from './vega-lite-statistics.ts';
import { stackRows } from './vega-lite-transform.ts';
import {
  categoryOf,
  isDiscrete,
  numberAt,
  overlapError,
  splitters,
  stackOf,
  type AxisKind,
  type Tuple,
  type UnitData,
} from './vega-lite-tuples.ts';
import type { UnitView } from './vega-lite-view.ts';

// Places marks on their scales, in the data's own terms.

export type Place = number | string;
export type Mark = {
  tuple: Tuple;
  x?: Place | undefined;
  x2?: Place | undefined;
  y?: Place | undefined;
  y2?: Place | undefined;
  theta?: number | undefined;
  theta2?: number | undefined;
};
export type Kinds = Partial<Record<'x' | 'y', AxisKind>>;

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

/** Place every mark on the scales' own terms, before any pixels. */
export function placeMarks(
  data: UnitData,
  kinds: Kinds,
  orient: 'horizontal' | 'vertical',
  rank: (tuple: Tuple) => number
): Mark[] {
  const { unit, tuples } = data;
  const { mark, channels } = unit;
  if (channels.theta || channels.radius || mark === 'arc')
    return placeArcs(data, rank);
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
      const start = categoryOf({ data, channel, tuple });
      return second
        ? { x: start, x2: categoryOf({ data, channel: second, tuple }) }
        : { x: start };
    }
    const edge = edgeOf(name, channel, tuple);
    if (second)
      return {
        x: edge ?? numberAt(tuple.values.get(channel)),
        x2: edgeOf(name, second, tuple) ?? numberAt(tuple.values.get(second)),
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
    checkOverlaps(data, along, across, Boolean(stacked));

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

  function edgeOf(name: 'x' | 'y', channel: Channel, tuple: Tuple) {
    // Vega-Lite's "width" and "height" name the plot's far edge.
    if (!channel.value) return undefined;
    const raw = tuple.values.get(channel);
    if (raw === 'width' || (raw === 0 && name === 'y')) return Infinity;
    if (raw === 'height' || raw === 0) return -Infinity;
    throw new Error(`${channel.path}.value: ${pixelHint}`);
  }
}

function offsets({ channels }: UnitView, along: 'x' | 'y') {
  const offset = channels[`${along}Offset`];
  return offset ? [offset] : [];
}

/** Marks drawn over each other would hide a mistake in the query. */
function checkOverlaps(
  data: UnitData,
  along: 'x' | 'y',
  across: 'x' | 'y',
  stacked: boolean
) {
  const { unit, tuples } = data;
  const [place, value] = [unit.channels[along], unit.channels[across]];
  if (!place || !value?.field || value.aggregate || stacked) return;
  const seen = new Set<string>();
  const series = [...splitters(unit), ...offsets(unit, along)];
  for (const tuple of tuples) {
    const key = JSON.stringify(
      [place, ...series].map(channel => keyOf(tuple.values.get(channel)))
    );
    if (seen.has(key))
      throw overlapError(value, categoryOf({ data, channel: place, tuple }));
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
      ? dayLength
      : Math.abs(places[0] ?? 0) / 10 || 1;
  for (const mark of marks) {
    const place = mark[name];
    if (typeof place !== 'number') continue;
    mark[name] = place - gap * 0.4;
    mark[`${name}2`] = place + gap * 0.4;
  }
}

function placeArcs(data: UnitData, rank: (tuple: Tuple) => number): Mark[] {
  const { unit, tuples } = data;
  const { theta, theta2 } = unit.channels;
  if (!theta) return tuples.map(tuple => ({ tuple, theta: 0, theta2: 1 }));
  if (isDiscrete(theta)) {
    const own = tuples.map(tuple =>
      categoryOf({ data, channel: theta, tuple })
    );
    const keys = [...new Set(own)];
    return tuples.map((tuple, index) => {
      const start = keys.indexOf(own[index] ?? '') / keys.length;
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
    const most = high(ends) || 1;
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
