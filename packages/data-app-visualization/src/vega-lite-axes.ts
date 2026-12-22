import { axisValueFormatter } from './chart-value-format.ts';
import type { PlotAxis } from './plot-layout.ts';
import { scaleTicks } from './plot-scale.ts';
import type { Channel } from './vega-lite-channel.ts';
import { categoryText, rawText } from './vega-lite-data.ts';
import { toDate } from './vega-lite-dates.ts';
import { dateName, dayLength } from './vega-lite-format.ts';
import type { Mark, Place } from './vega-lite-marks.ts';
import type { Params } from './vega-lite-report.ts';
import {
  boundOf,
  checkLog,
  roundDates,
  shapeOf,
  usersOf,
  type Layer,
} from './vega-lite-scales.ts';
import { high, low } from './vega-lite-statistics.ts';
import {
  categoriesOf,
  entriesOf,
  kindOf,
  labelOf,
  numberAt,
  orderCategories,
  stackOf,
  type AxisKind,
} from './vega-lite-tuples.ts';
import { isConstant } from './vega-lite-view.ts';

// Gives the marks of every layer on an axis one scale, with ticks and a title.

/** A layer whose values have their places. */
export type Placed = Layer & {
  orient: 'horizontal' | 'vertical';
  marks: readonly Mark[];
};
type User = { data: Placed; channel: Channel };
const kindNames = { band: 'categories', number: 'numbers', time: 'dates' };

export function axisKind(name: 'x' | 'y', layers: readonly Layer[]): AxisKind {
  const channels = usersOf(name, layers)
    .map(({ channel }) => channel)
    .filter(channel => !channel.value);
  // A constant names a category when the axis has them, such as a year.
  const isNamed = channels.some(
    channel => !channel.datum && kindOf(channel) === 'band'
  );
  const [first, ...others] = isNamed
    ? channels.filter(channel => !channel.datum)
    : channels;
  if (!first) return 'number';
  const kind = kindOf(first);
  const other = others.find(channel => kindOf(channel) !== kind);
  if (other)
    throw new Error(
      `${other.path}: layers mix ${kindNames[kind]} and ${kindNames[kindOf(other)]} on one axis. Give them the same type.`
    );
  return kind;
}

export function axisOf(
  name: 'x' | 'y',
  layers: readonly Placed[],
  params: Params
): PlotAxis {
  const kind = axisKind(name, layers);
  const users = usersOf(name, layers);
  const guides = users.map(({ channel }) => channel.guide);
  const format = firstOf(guides, 'format');
  const values = firstOf(guides, 'values');
  const rename = firstOf(guides, 'label');
  const shared = {
    label: axisLabel(users, kind),
    ...(guides.every(guide => guide.hidden) && { hidden: true }),
  };

  function tick<T extends Place>(value: T, text: string, index: number) {
    const label = rename
      ? rawText(rename({ value, label: text, index }, params) ?? '').trim()
      : text;
    return { value, label };
  }

  if (kind === 'band') {
    const { domain, categories } = bandOf(name, users);
    const shown = values && new Set(values.map(categoryText));
    return {
      scale: 'band',
      domain,
      ...shared,
      ...((shown || rename || format) && {
        ticks: domain
          .filter(key => !shown || shown.has(key))
          .map((key, index) =>
            tick(key, labelOf(categories.get(key), key), index)
          ),
      }),
    };
  }

  const { shape, range, nice, reversed } = rangeOf(name, users, kind);
  const { domain, ticks: found } =
    kind === 'time'
      ? { domain: range, ticks: undefined }
      : scaleTicks(shape, range, { nice });
  const [least, most] = domain;
  return {
    ...shape,
    ...shared,
    domain: reversed ? [most, least] : [least, most],
    ticks: found ? numberTicks(found) : timeTicks(),
  };

  function numberTicks(found: readonly number[]) {
    const at = values?.flatMap(value => numberAt(value) ?? []) ?? found;
    const isLinear = shape.scale === 'linear';
    const isShare = users.some(
      ({ data }) => stackOf(data.unit, name) === 'normalize'
    );
    // Steps that grow need as many digits as each value does.
    const write =
      format ??
      (isLinear
        ? axisValueFormatter(at, isShare ? { kind: 'ratio' } : undefined)
        : (value: number) => axisValueFormatter([value])(value));
    return at.map((value, index) => tick(value, write(value), index));
  }

  /** Dates in the spec's own words; the axis writes them otherwise. */
  function timeTicks() {
    if (!format && !values && !rename) return undefined;
    const times =
      values?.flatMap(value => toDate(value)?.getTime() ?? []) ??
      // About as many as fit a card; the axis skips those that would touch.
      roundDates(range, 480);
    const write = format ?? dateName;
    return times
      .map((time, index) => tick(time, write(new Date(time)), index))
      .filter(({ label }, index, all) => label !== all[index - 1]?.label);
  }
}

/** The first setting that a layer on the axis gives. */
function firstOf<T, K extends keyof T>(items: readonly T[], key: K) {
  return items.map(item => item[key]).find(value => value !== undefined);
}

function bandOf(name: 'x' | 'y', users: readonly User[]) {
  const placed = users.filter(({ channel }) => !channel.value);
  const categories = categoriesOf(
    placed.flatMap(({ data, channel }) => {
      const second = data.unit.channels[`${name}2`];
      return [channel, ...(second ? [second] : [])].flatMap(own => [
        ...entriesOf(data, own),
      ]);
    })
  );
  const order = orderCategories(users, categories);
  const isReversed = users.some(({ channel }) => channel.scale.reverse);
  return { categories, domain: isReversed ? order.toReversed() : order };
}

/** The numbers or times an axis covers, and which way it runs. */
function rangeOf(
  name: 'x' | 'y',
  users: readonly User[],
  kind: 'number' | 'time'
) {
  const isTime = kind === 'time';
  const channels = users.map(({ channel }) => channel);
  const scales = channels.map(({ scale }) => scale);
  const shape = shapeOf({
    type: isTime ? 'time' : firstOf(scales, 'type'),
    exponent: firstOf(scales, 'exponent'),
    base: firstOf(scales, 'base'),
    constant: firstOf(scales, 'constant'),
  });
  const [lead] = channels;
  const isLog = shape.scale === 'log';
  const numbers = users
    .flatMap(({ data }) => data.marks)
    .flatMap(mark => [mark[name], mark[`${name}2`]])
    .filter(value => typeof value === 'number' && Number.isFinite(value))
    // A bar has no zero to start from on a log scale, so it starts at the axis.
    .filter((value): value is number => !isLog || value !== 0);
  if (isLog && lead) checkLog(lead, numbers);

  const written = firstOf(scales, 'domain');
  const fixed = written?.flatMap(value => boundOf(value, isTime) ?? []);
  if (written && (written.length < 2 || fixed?.length !== written.length))
    throw new Error(
      `${lead?.path}.scale.domain: expected two ${isTime ? 'dates' : 'numbers'}.`
    );
  const union = firstOf(scales, 'union') ?? [];
  numbers.push(...union.flatMap(value => boundOf(value, isTime) ?? []));
  if (!isTime && !isLog && users.some(user => startsAtZero(user, name)))
    numbers.push(0);
  const ends =
    fixed ?? (numbers.length ? [low(numbers), high(numbers)] : [0, 1]);
  let [from = 0, to = 1] = [ends[0], ends.at(-1)];
  if (isTime && from === to) {
    from -= dayLength / 2;
    to += dayLength / 2;
  }
  const [least, most] = [
    boundOf(firstOf(scales, 'min'), isTime),
    boundOf(firstOf(scales, 'max'), isTime),
  ];
  from = least ?? from;
  to = most ?? to;
  const isDescending = channels.some(
    ({ scale, sort }) =>
      scale.reverse || (sort?.by === 'value' && sort.descending)
  );
  return {
    shape,
    range: [Math.min(from, to), Math.max(from, to)] as const,
    reversed: from > to !== isDescending,
    nice:
      !fixed &&
      least === undefined &&
      most === undefined &&
      channels.every(({ scale, bin }) => scale.nice && !bin),
  };
}

function startsAtZero({ data, channel }: User, name: 'x' | 'y') {
  const { zero, domain } = channel.scale;
  if (zero !== undefined) return zero;
  const { mark, channels } = data.unit;
  if (channel.bin || domain || channel.type !== 'quantitative') return false;
  const measured = data.orient === 'vertical' ? 'y' : 'x';
  if (['bar', 'area', 'line', 'trail'].includes(mark))
    return name === measured && !channels[`${name}2`];
  return channel.field !== undefined;
}

function axisLabel(users: readonly User[], kind: AxisKind) {
  // A line at a constant names itself.
  const own = users
    .filter(
      ({ data: { unit }, channel }) =>
        !channel.guide.hidden && !(unit.mark === 'rule' && isConstant(unit))
    )
    .map(({ channel }) => channel);
  const written = own.flatMap(({ title }) => title ?? []);
  if (written.length) return [...new Set(written)].join(', ');
  // Categories and dates speak for themselves.
  if (kind !== 'number' || own.some(({ title }) => title === null))
    return undefined;
  return own.find(({ field, aggregate }) => field || aggregate)?.name;
}
