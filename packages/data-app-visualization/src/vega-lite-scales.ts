import { dateTicks } from './chart-model.ts';
import { shareIn, scaleTypes, type ScaleShape } from './plot-scale.ts';
import type { Cell, CellLayer } from './vega-lite-cells.ts';
import type { Channel, ChannelName, Scale } from './vega-lite-channel.ts';
import { groupBy } from './vega-lite-data.ts';
import { toDate } from './vega-lite-dates.ts';
import type { Params } from './vega-lite-report.ts';
import {
  branchOf,
  categoryOf,
  isDiscrete,
  kindOf,
  numberAt,
  orderCategories,
  type Entry,
  type UnitData,
  type Use,
} from './vega-lite-tuples.ts';

// Finds which layers share a scale, and what they put on it.

/** A layer with its values, before they become marks. */
export type Layer = Omit<CellLayer, 'rows'> &
  UnitData & { id: string; cell: Cell };

/** Make each scale once, and find it by the id of a layer that draws on it. */
export function scalesOf<L extends Layer, S>(
  name: ChannelName,
  layers: readonly L[],
  make: (users: readonly L[]) => S
): Map<string, S> {
  const groups = groupBy(
    layers.filter(({ unit }) => unit.channels[name]),
    ({ cell, apart, end, unit }) =>
      JSON.stringify([
        cell.scales[name],
        apart[name],
        name === 'y' && end,
        // Layers agree on an axis; elsewhere, numbers and categories differ.
        name === 'x' || name === 'y' || sharedKind(unit.channels[name]),
      ])
  );
  return new Map(
    [...groups.values()].flatMap(users => {
      const scale = make(users);
      return users.map(({ id }) => [id, scale] as const);
    })
  );
}

/** What a channel puts on its scale. One that needs no scale fits any. */
function sharedKind(channel: Channel | undefined) {
  if (!channel) return 'band';
  const drawn = [
    channel,
    ...channel.conditions.map(({ channel: branch }) => branch),
  ].find(own => (own.field || own.aggregate || own.datum) && !isRaw(own));
  return drawn ? kindOf(drawn) : 'band';
}

/** Each layer's own channel on a scale they share. */
export function usersOf<L extends UnitData>(
  name: ChannelName,
  layers: readonly L[]
): { data: L; channel: Channel }[] {
  return layers.flatMap(data => {
    const channel = data.unit.channels[name];
    return channel ? [{ data, channel }] : [];
  });
}

/** What marks put on a scale: categories in order, or numbers. */
export type Values = {
  /** Names the scale: the first channel with a column, or the first. */
  lead: Use | undefined;
  categories: Map<string, Entry>;
  keys: string[];
  places: Map<string, number>;
  numbers: number[];
};

export function valuesOn(
  name: ChannelName,
  layers: readonly Layer[],
  params: Params
): Values {
  const categories = new Map<string, Entry>();
  const numbers: number[] = [];
  let lead: Values['lead'];
  for (const { data, channel } of usersOf(name, layers))
    for (const tuple of data.tuples) {
      const branch = branchOf(channel, tuple, params);
      if (!branch || isRaw(branch)) continue;
      const entry = { data, channel: branch, tuple };
      if (!lead?.channel.field) lead = entry;
      if (isDiscrete(branch)) {
        const key = categoryOf(entry);
        if (!categories.has(key)) categories.set(key, entry);
        continue;
      }
      // As in Vega, bins reach to the end of the last; dates only start.
      const ends = branch.bin ? [tuple.values, tuple.ends] : [tuple.values];
      for (const values of ends) {
        const number = numberAt(values.get(branch));
        if (number !== undefined) numbers.push(number);
      }
    }
  if (lead && lead.channel.scale.type === 'log')
    checkLog(lead.channel, numbers);
  // The domain of a scale for numbers names no categories.
  const keys = categories.size
    ? orderCategories(usersOf(name, layers), categories)
    : [];
  return {
    lead,
    categories,
    keys,
    places: new Map(keys.map((key, index) => [key, index])),
    numbers,
  };
}

/** Whether a channel's values are drawn as they are, without a scale. */
export function isRaw({ value, scale }: Channel) {
  return value !== undefined || scale.raw;
}

export function checkLog({ path }: Channel, numbers: readonly number[]) {
  if (numbers.some(value => value <= 0))
    throw new Error(
      `${path}.scale.type: a log scale needs values above zero. Use "symlog", or filter them.`
    );
}

/** A value the spec writes, such as the end of a domain, on a scale. */
export function boundOf(value: unknown, isTime: boolean) {
  return numberAt(isTime ? toDate(value) : value);
}

export function shapeOf({
  type,
  exponent,
  base,
  constant,
}: Pick<Scale, 'type' | 'exponent' | 'base' | 'constant'>): ScaleShape {
  return {
    scale: scaleTypes.find(known => known === type) ?? 'linear',
    exponent,
    base,
    constant,
  };
}

/** Where a number falls between the ends of a scale's range. */
export function shareOf(scale: Scale, range: readonly [number, number]) {
  const share = shareIn(shapeOf(scale), range);
  return (value: number) => {
    const found = share(value);
    return Number.isFinite(found) ? found : 0;
  };
}

/** Round dates across a range, as many as fit a width in pixels. */
export function roundDates(range: readonly [number, number], width: number) {
  return dateTicks(range, width, text => text.length * 7).map(
    ({ time }) => time
  );
}

/** A legend's title: written, hidden by null, or named after its column. */
export function legendTitle({ title, name }: Channel) {
  return title === null ? undefined : (title ?? name);
}
