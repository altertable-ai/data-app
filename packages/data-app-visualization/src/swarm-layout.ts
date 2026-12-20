/** An item to place, at its pixel position along the axis. */
export type SwarmPoint<Item> = {
  item: Item;
  position: number;
  group: string | undefined;
};

/** A placed dot: the items it stands for, where it sits along the axis, and
 * how far it sits above (negative) or below (positive) the center line. */
export type SwarmDot<Item> = {
  items: readonly Item[];
  position: number;
  offset: number;
  group: string | undefined;
};

/** Every item as its own dot, or, when even the smallest dots overflow the
 * height, each dot standing for up to `itemsPerDot` items of one group. */
export type SwarmLayout<Item> =
  | { kind: 'each'; radius: number; dots: readonly SwarmDot<Item>[] }
  | {
      kind: 'grouped';
      radius: number;
      itemsPerDot: number;
      dots: readonly SwarmDot<Item>[];
    };

/** Dot radii in pixels: the largest a dot draws at, the smallest before dots
 * group, and the size of a dot that stands for several items. */
export const swarmRadius = { largest: 6, smallest: 2, grouped: 2.5 };

/** How many items one dot stands for, tried in turn until the swarm fits. */
const groupSizes = [2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 25, 32, 40, 50];

/** Packs dots along an axis without overlap: each keeps its exact position
 * and moves across to the free spot nearest the center line. Dots shrink
 * until the busiest stretch fits `height`, then group items of the same group. */
export function swarmLayout<Item>(
  points: readonly SwarmPoint<Item>[],
  height: number
): SwarmLayout<Item> {
  const sorted = [...points].sort((a, b) => a.position - b.position);
  const half = height / 2;
  const each = sorted.map(point => ({
    items: [point.item],
    position: point.position,
    group: point.group,
  }));
  const largest = pack(each, swarmRadius.largest, height);
  if (largest && largest.half <= half)
    return { kind: 'each', radius: swarmRadius.largest, dots: largest.dots };
  const smallest = pack(each, swarmRadius.smallest, height);
  if (smallest && smallest.half <= half) {
    // The largest radius that still fits, to a tenth of a pixel or so.
    let fits = { radius: swarmRadius.smallest, dots: smallest.dots };
    let low = swarmRadius.smallest;
    let high = swarmRadius.largest;
    for (let step = 0; step < 6; step++) {
      const radius = (low + high) / 2;
      const packed = pack(each, radius, height);
      if (packed && packed.half <= half) {
        fits = { radius, dots: packed.dots };
        low = radius;
      } else high = radius;
    }
    return { kind: 'each', ...fits };
  }
  const sizes = groupSizesUpTo(sorted.length);
  for (const size of sizes) {
    const grouped = chunk(sorted, size);
    const packed = pack(grouped, swarmRadius.grouped, height);
    if (packed && packed.half <= half) return grouping(size, packed.dots);
  }
  // Too crowded even with one dot per group: draw that, past the height.
  const size = sorted.length;
  return grouping(size, place(chunk(sorted, size), swarmRadius.grouped).dots);
}

function grouping<Item>(
  itemsPerDot: number,
  dots: readonly SwarmDot<Item>[]
): SwarmLayout<Item> {
  return { kind: 'grouped', radius: swarmRadius.grouped, itemsPerDot, dots };
}

/** The group sizes to try, then doubling, below `count` items. */
function groupSizesUpTo(count: number) {
  const sizes = groupSizes.filter(size => size < count);
  for (let size = (sizes.at(-1) ?? 1) * 2; size < count; size *= 2)
    sizes.push(size);
  return sizes;
}

type Unplaced<Item> = Omit<SwarmDot<Item>, 'offset'>;

/** Runs of up to `size` items of one group, in axis order, each at the
 * mean position of its items. */
function chunk<Item>(sorted: readonly SwarmPoint<Item>[], size: number) {
  const byGroup = new Map<string | undefined, SwarmPoint<Item>[]>();
  for (const point of sorted) {
    const list = byGroup.get(point.group);
    if (list) list.push(point);
    else byGroup.set(point.group, [point]);
  }
  const dots: Unplaced<Item>[] = [];
  for (const [group, list] of byGroup)
    for (let start = 0; start < list.length; start += size) {
      const run = list.slice(start, start + size);
      let sum = 0;
      for (const point of run) sum += point.position;
      dots.push({
        items: run.map(point => point.item),
        position: sum / run.length,
        group,
      });
    }
  return dots.sort((a, b) => a.position - b.position);
}

/** Places dots at `radius`, unless a quick density check shows they cannot
 * fit `height`, which skips most layouts that would fail. */
function pack<Item>(
  dots: readonly Unplaced<Item>[],
  radius: number,
  height: number
) {
  return crowded(dots, radius, height) ? undefined : place(dots, radius);
}

/** Whether some stretch holds more dots than `height` fits even at the
 * densest packing of circles. */
function crowded<Item>(
  dots: readonly Unplaced<Item>[],
  radius: number,
  height: number
) {
  const span = 8 * radius;
  const area = (Math.PI * radius * radius) / 0.9069;
  let start = 0;
  for (let index = 0; index < dots.length; index++) {
    const position = dots[index]?.position ?? 0;
    while (position - (dots[start]?.position ?? position) > span) start++;
    if (((index - start + 1) * area) / (span + 2 * radius) > height)
      return true;
  }
  return false;
}

/** Each dot, in axis order, takes the free offset nearest the center among
 * the dots already placed within a diameter of it. */
function place<Item>(dots: readonly Unplaced<Item>[], radius: number) {
  const diameter = 2 * radius;
  const offsets = new Float64Array(dots.length);
  const lows: number[] = [];
  const highs: number[] = [];
  const order: number[] = [];
  let start = 0;
  let half = 0;
  for (let index = 0; index < dots.length; index++) {
    const position = dots[index]?.position ?? 0;
    while (position - (dots[start]?.position ?? position) >= diameter) start++;
    lows.length = 0;
    highs.length = 0;
    order.length = 0;
    // Each placed neighbor blocks the offsets where the two would overlap.
    for (let other = start; other < index; other++) {
      const across = position - (dots[other]?.position ?? 0);
      const reach = Math.sqrt(diameter * diameter - across * across);
      const at = offsets[other] ?? 0;
      lows.push(at - reach);
      highs.push(at + reach);
      order.push(order.length);
    }
    order.sort((a, b) => (lows[a] ?? 0) - (lows[b] ?? 0));
    // Merged runs of blocked offsets: the free offset nearest 0 is 0 itself,
    // or an end of the run that covers it.
    let offset = 0;
    let low = Infinity;
    let high = -Infinity;
    for (let at = 0; at <= order.length; at++) {
      const next = order[at];
      if (next !== undefined && (lows[next] ?? 0) < high) {
        high = Math.max(high, highs[next] ?? 0);
        continue;
      }
      if (low < 0 && high > 0) {
        offset = -low < high ? low : high;
        // Alternate sides on a tie, so a column grows evenly.
        if (-low === high) offset = index % 2 ? low : high;
        break;
      }
      if (next !== undefined) {
        low = lows[next] ?? 0;
        high = highs[next] ?? 0;
      }
    }
    offsets[index] = offset;
    half = Math.max(half, Math.abs(offset) + radius);
  }
  return {
    half,
    dots: dots.map((dot, index): SwarmDot<Item> => ({
      ...dot,
      offset: offsets[index] ?? 0,
    })),
  };
}
