import { chartPaletteColor } from './chartColor.ts';
import { scaleTicks } from './plot-scale.ts';
import { plotShapes } from './spec.ts';
import { writeWith, type ColorScale } from './vega-lite-colors.ts';
import type { Params } from './vega-lite-report.ts';
import {
  boundOf,
  isRaw,
  legendTitle,
  roundDates,
  shapeOf,
  shareOf,
  valuesOn,
  type Layer,
} from './vega-lite-scales.ts';
import { high, low } from './vega-lite-statistics.ts';
import {
  branchOf,
  categoryOf,
  isDiscrete,
  labelOf,
  numberAt,
  type Tuple,
} from './vega-lite-tuples.ts';

// Sizes, shapes, dashes and other settings that data gives to marks.

export const settingNames = [
  'size',
  'strokeWidth',
  'opacity',
  'shape',
  'strokeDash',
  'angle',
  'radius',
] as const;
type SettingName = (typeof settingNames)[number];
type Setting = number | string | undefined;
export type SettingScale = {
  read: (layer: Layer, tuple: Tuple) => Setting;
  key: object | undefined;
  /** The color scale that the key already covers. */
  covers: ColorScale | undefined;
};

const dashes = ['', '6 4', '2 3', '10 4 2 4', '1 4', '12 6'];

export function settingOf(
  name: SettingName,
  users: readonly Layer[],
  colors: readonly ColorScale[],
  params: Params
): SettingScale {
  const { lead, categories, keys, places, numbers } = valuesOn(
    name,
    users,
    params
  );
  const scale = lead?.channel.scale;
  const isTime = lead?.channel.type === 'temporal';
  const domain = scale?.domain?.flatMap(value => boundOf(value, isTime) ?? []);
  const fromZero =
    !isTime &&
    scale?.type !== 'log' &&
    (scale?.zero ??
      (name === 'size' || name === 'strokeWidth' || name === 'radius'));
  const least = low(numbers);
  const range = [
    domain?.[0] ?? (fromZero ? Math.min(0, least) : least),
    domain?.at(-1) ?? high(numbers),
  ] as const;
  const share = scale ? shareOf(scale, range) : () => 0;

  function forPlace(place: number, mark: string): Setting {
    if (name === 'shape') return plotShapes[place % plotShapes.length];
    if (name === 'strokeDash') return dashes[place % dashes.length];
    const share = (place + 1) / keys.length;
    // Rings are as wide as each other, whatever they hold.
    return name === 'radius' ? share : settingAt(name, share, mark);
  }

  function read(layer: Layer, tuple: Tuple): Setting {
    const { mark, channels } = layer.unit;
    const channel = branchOf(channels[name], tuple, params);
    if (!channel) return undefined;
    const value = tuple.values.get(channel);
    if (isRaw(channel)) return constant(name, value, mark);
    if (isDiscrete(channel)) {
      const key = categoryOf({ data: layer, channel, tuple });
      return forPlace(places.get(key) ?? keys.length, mark);
    }
    const number = numberAt(value);
    return number === undefined
      ? undefined
      : settingAt(name, share(number), mark);
  }

  const field = lead?.channel.field?.name;
  const colored = colors.find(
    color =>
      field !== undefined &&
      color.field === field &&
      color.users.some(user => users.includes(user))
  );
  const key = keyOf();
  return { read, key, covers: key && keys.length ? colored : undefined };

  function keyOf() {
    if (
      !lead ||
      lead.channel.guide.hidden ||
      name === 'angle' ||
      name === 'radius' ||
      // The color key already names the same values.
      (name === 'opacity' &&
        users.every(({ unit }) => unit.channels.color?.field?.name === field))
    )
      return undefined;
    const mark = users[0]?.unit.mark ?? 'point';
    const property =
      name === 'strokeDash' ? 'dash' : name === 'strokeWidth' ? 'size' : name;
    if (keys.length)
      return {
        label: lead.channel.title ?? undefined,
        items: keys.map((key, place) => ({
          label: labelOf(categories.get(key), key),
          [property]: forPlace(place, mark),
          ...(colored && { color: chartPaletteColor(place), group: key }),
        })),
      };
    if (!numbers.length || !scale) return undefined;
    const span = [low(range), high(range)] as const;
    const { ticks } = isTime
      ? { ticks: roundDates(span, 240) }
      : scaleTicks(shapeOf(scale), span, { nice: false, count: 3 });
    return {
      label: legendTitle(lead.channel),
      items: ticks
        .filter(value => value !== 0 || !fromZero)
        .map(value => ({
          label: writeWith(lead, value),
          [property]: settingAt(name, share(value), mark),
        })),
    };
  }
}

/** What a share of the scale's range, from 0 to 1, looks like on a mark. */
function settingAt(name: SettingName, share: number, mark: string): number {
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

/** A setting as the spec or the data writes it, in Vega's units. */
function constant(name: SettingName, value: unknown, mark: string): Setting {
  if (name === 'shape') return plotShapes.find(shape => shape === value);
  if (name === 'strokeDash')
    return Array.isArray(value) ? value.map(Number).join(' ') : undefined;
  const number = numberAt(value);
  if (number === undefined || name === 'radius') return undefined;
  if (name === 'opacity') return Math.max(0, Math.min(1, number));
  return name === 'size' && !['text', 'line', 'rule', 'trail'].includes(mark)
    ? Math.sqrt(Math.max(0, number) / Math.PI)
    : number;
}
