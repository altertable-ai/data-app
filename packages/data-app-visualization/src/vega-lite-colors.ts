import { colorScale } from './chart-scales.ts';
import { chartPaletteColor } from './chartColor.ts';
import type { Channel } from './vega-lite-channel.ts';
import { categoryText, groupBy } from './vega-lite-data.ts';
import type { Params } from './vega-lite-report.ts';
import {
  boundOf,
  isRaw,
  legendTitle,
  shareOf,
  valuesOn,
  type Layer,
} from './vega-lite-scales.ts';
import { high, low, quantile, sorted } from './vega-lite-statistics.ts';
import {
  branchOf,
  categoryOf,
  isDiscrete,
  labelOf,
  numberAt,
  type Tuple,
  type Use,
} from './vega-lite-tuples.ts';
import { isConstant } from './vega-lite-view.ts';

// Colors marks from the SDK's own palette, and names the colors in a key.

export type ColorScale = {
  users: readonly Layer[];
  /** The column it colors, when it colors by category. */
  field: string | undefined;
  /** How many of the palette's colors it takes. */
  size: number;
  /** A mark's place among the categories, which orders stacks. */
  rank: (layer: Layer, tuple: Tuple) => number;
  paint: (layer: Layer, tuple: Tuple) => { color?: string; group?: string };
  key: object | undefined;
};

const other = 'var(--atbl-chart-other)';

export function colorsOf(users: readonly Layer[], params: Params): ColorScale {
  const { lead, categories, keys, places, numbers } = valuesOn(
    'color',
    users,
    params
  );
  const field = lead?.channel.field;
  const shade =
    lead && !keys.length ? shadesOf(lead.channel, numbers) : undefined;

  function branch(layer: Layer, tuple: Tuple) {
    return branchOf(layer.unit.channels.color, tuple, params);
  }

  return {
    users,
    field: keys.length ? field?.name : undefined,
    size: keys.length,
    rank(layer, tuple) {
      const channel = branch(layer, tuple);
      const drawn = channel && !isRaw(channel) ? channel : undefined;
      if (drawn && !isDiscrete(drawn)) return 0;
      const key = drawn
        ? categoryOf({ data: layer, channel: drawn, tuple })
        : // Labels in a color of their own follow the marks they sit on.
          categoryText(tuple.rows[0] && field?.read(tuple.rows[0]));
      return places.get(key) ?? keys.length;
    },
    paint(layer, tuple) {
      const channel = branch(layer, tuple);
      if (!channel) return {};
      const value = tuple.values.get(channel);
      if (isRaw(channel)) {
        const color = cssColor(value);
        return color ? { color } : {};
      }
      if (isDiscrete(channel)) {
        const group = categoryOf({ data: layer, channel, tuple });
        const place = places.get(group);
        return {
          color: place === undefined ? other : chartPaletteColor(place),
          group,
        };
      }
      const number = numberAt(value);
      return {
        color: number === undefined || !shade ? other : shade.paint(number),
      };
    },
    key: keyOf(),
  };

  function keyOf() {
    if (!lead || users.every(({ unit }) => unit.channels.color?.guide.hidden))
      return undefined;
    if (!keys.length)
      return (
        (numbers.length &&
          shade && {
            label: legendTitle(lead.channel),
            ...shade.key(value => writeWith(lead, value)),
          }) ||
        undefined
      );
    // Labels under the axis already name its own categories.
    const named = users.every(({ unit: { channels } }) =>
      [channels.x, channels.y].some(
        channel => channel?.field?.name === field?.name
      )
    );
    if (named) return undefined;
    return {
      label: lead.channel.title ?? undefined,
      items: keys.map((key, index) => ({
        label: labelOf(categories.get(key), key),
        color: chartPaletteColor(index),
        group: key,
      })),
    };
  }
}

/** A number of a scale, or a time it holds as a number, as its key reads. */
export function writeWith({ data, channel }: Use, value: number) {
  const shown = channel.type === 'temporal' ? new Date(value) : value;
  return data.names.get(channel)?.text(shown) ?? categoryText(shown);
}

/** Colors for numbers: a ramp, or a few steps where the scale has breaks. */
function shadesOf(channel: Channel, numbers: readonly number[]) {
  const { scale, type } = channel;
  const isTime = type === 'temporal';
  const domain =
    scale.domain?.flatMap(value => boundOf(value, isTime) ?? []) ?? [];
  const breaks = breaksOf(channel, numbers, domain);
  if (breaks) {
    const paint = colorScale({
      domain: [0, Math.max(1, breaks.length)],
      midpoint: undefined,
    });
    return {
      paint: (value: number) =>
        paint(breaks.filter(edge => value >= edge).length),
      key: (write: (value: number) => string) => ({
        items: Array.from({ length: breaks.length + 1 }, (_, index) => {
          const [from, to] = [breaks[index - 1], breaks[index]];
          return {
            label:
              from === undefined
                ? `< ${write(to ?? 0)}`
                : to === undefined
                  ? `≥ ${write(from)}`
                  : `${write(from)}–${write(to)}`,
            color: paint(index),
          };
        }),
      }),
    };
  }

  const known = domain.length ? domain : numbers;
  const from = boundOf(scale.min, isTime) ?? low(known);
  const to = boundOf(scale.max, isTime) ?? high(known);
  const midpoint =
    scale.middle ?? (domain.length === 3 ? domain[1] : undefined);
  const paint = colorScale({ domain: [from, to], midpoint });
  const share = shareOf(scale, [from, to]);
  return {
    paint: (value: number) =>
      paint(
        midpoint === undefined && scale.type && scale.type !== 'linear'
          ? from + (to - from) * share(value)
          : value
      ),
    key: (write: (value: number) => string) => ({
      ramp: {
        colors: Array.from({ length: 9 }, (_, index) =>
          paint(from + ((to - from) * index) / 8)
        ),
        low: write(from),
        high: write(to),
      },
    }),
  };
}

/** Where a color scale with a few steps changes color. */
function breaksOf(
  { path, scale, bin }: Channel,
  numbers: readonly number[],
  domain: readonly number[]
): number[] | undefined {
  const shares = Array.from(
    { length: scale.count - 1 },
    (_, index) => (index + 1) / scale.count
  );
  switch (scale.type) {
    case 'threshold':
      if (!domain.length)
        throw new Error(
          `${path}.scale.domain: a threshold scale needs its thresholds.`
        );
      return sorted(domain);
    case 'quantile': {
      const ordered = sorted(numbers);
      return shares.map(share => quantile(ordered, share));
    }
    case 'quantize': {
      const known = domain.length ? domain : numbers;
      const [from, to] = [low(known), high(known)];
      return shares.map(share => from + (to - from) * share);
    }
    default:
      return bin && !bin.binned
        ? sorted([...new Set(numbers)]).slice(1, -1)
        : undefined;
  }
}

/** Colors for layers without data on color, apart where the spec sets them
 * apart, by the layer's id. */
export function plainColors(
  layers: readonly Layer[],
  scales: readonly ColorScale[]
): Map<string, string> {
  const colors = new Map<string, string>();
  for (const own of groupBy(layers, ({ cell }) => cell).values()) {
    const taken = Math.max(
      0,
      ...scales
        .filter(({ users }) => users.some(layer => own.includes(layer)))
        .map(({ size }) => size)
    );
    const names: string[] = [];
    for (const { id, unit } of own) {
      const { mark, options } = unit;
      if (options.part === 'median') colors.set(id, 'var(--atbl-surface)');
      const neutral =
        mark === 'text' ||
        options.part === 'whisker' ||
        (mark === 'rule' && (taken > 0 || isConstant(unit))) ||
        (mark === 'tick' && own.length > 1 && options.part !== undefined);
      if (neutral) continue;
      const name = options.color ?? '';
      if (!names.includes(name)) names.push(name);
      colors.set(id, chartPaletteColor(taken + names.indexOf(name)));
    }
  }
  return colors;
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
