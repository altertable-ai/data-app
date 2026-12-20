/** An item to place, at its pixel position along the axis. */
export type SwarmPoint<Item> = {
  item: Item;
  position: number;
  group: string | undefined;
};

/** A placed dot: the items it stands for, in axis order, where it sits along
 * the axis, and how far it sits above (negative) or below (positive) the
 * center line. */
export type SwarmDot<Item> = {
  items: readonly [Item, ...Item[]];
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

type Unplaced<Item> = Omit<SwarmDot<Item>, 'offset'>;

type Interval = { low: number; high: number };

/** Packs dots along an axis without overlap: each keeps its exact position
 * and moves across to the free spot nearest the center line. Dots shrink
 * until the busiest stretch fits `height`, then group items of the same group. */
export function swarmLayout<Item>(
  points: readonly SwarmPoint<Item>[],
  height: number
): SwarmLayout<Item> {
  const sorted = [...points].sort((a, b) => a.position - b.position);
  const each = sorted.map((point): Unplaced<Item> => ({
    items: [point.item],
    position: point.position,
    group: point.group,
  }));
  const largest = fit(each, swarmRadius.largest, height);
  if (largest)
    return { kind: 'each', radius: swarmRadius.largest, dots: largest };
  const smallest = fit(each, swarmRadius.smallest, height);
  if (smallest) {
    // The largest radius that still fits, to a quarter of a pixel.
    let best = { radius: swarmRadius.smallest, dots: smallest };
    let tooLarge = swarmRadius.largest;
    for (let step = 0; step < 4; step++) {
      const radius = (best.radius + tooLarge) / 2;
      const dots = fit(each, radius, height);
      if (dots) best = { radius, dots };
      else tooLarge = radius;
    }
    return { kind: 'each', ...best };
  }
  for (const size of groupSizesUpTo(sorted.length)) {
    const dots = fit(chunk(sorted, size), swarmRadius.grouped, height);
    if (dots) return grouped(size, dots);
  }
  // Too crowded even with one dot per group: draw that, past the height.
  // Without a limit, placing never gives up.
  const size = sorted.length;
  const dots = place(chunk(sorted, size), swarmRadius.grouped, Infinity);
  return grouped(size, dots ?? []);
}

function grouped<Item>(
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
      const [head, ...tail] = list.slice(start, start + size);
      if (!head) continue;
      let sum = head.position;
      for (const point of tail) sum += point.position;
      dots.push({
        items: [head.item, ...tail.map(point => point.item)],
        position: sum / (tail.length + 1),
        group,
      });
    }
  return dots.sort((a, b) => a.position - b.position);
}

/** The dots placed at `radius`, if they fit `height`. A quick density check
 * skips most radii that cannot fit before placing any dot, and placing stops
 * at the first dot that overflows. */
function fit<Item>(
  dots: readonly Unplaced<Item>[],
  radius: number,
  height: number
) {
  return crowded(dots, radius, height)
    ? undefined
    : place(dots, radius, height / 2 - radius);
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
  for (const [index, dot] of dots.entries()) {
    while (dot.position - (dots[start]?.position ?? dot.position) > span)
      start++;
    if (((index - start + 1) * area) / (span + 2 * radius) > height)
      return true;
  }
  return false;
}

/** Each dot, in axis order, takes the free offset nearest the center among
 * the dots already placed within a diameter of it; none, as soon as a dot
 * would sit further than `limit` from the center. */
function place<Item>(
  dots: readonly Unplaced<Item>[],
  radius: number,
  limit: number
) {
  const diameter = 2 * radius;
  const placed: SwarmDot<Item>[] = [];
  let start = 0;
  for (const [index, dot] of dots.entries()) {
    while (dot.position - (placed[start]?.position ?? dot.position) >= diameter)
      start++;
    // Each placed neighbor blocks the offsets where the two would overlap.
    const blocked = placed.slice(start).map((other): Interval => {
      const across = dot.position - other.position;
      const reach = Math.sqrt(diameter * diameter - across * across);
      return { low: other.offset - reach, high: other.offset + reach };
    });
    // Alternate sides on a tie, so a column grows evenly.
    const offset = nearestFree(blocked, index % 2 === 1);
    if (Math.abs(offset) > limit) return undefined;
    placed.push({ ...dot, offset });
  }
  return placed;
}

/** The offset nearest 0 outside every blocked interval: 0 itself when it is
 * free, else the nearer end of the merged run that covers it, the one above
 * the line (negative) on a tie when `aboveOnTie`. */
function nearestFree(blocked: Interval[], aboveOnTie: boolean) {
  const runs: Interval[] = [];
  for (const interval of blocked.sort((a, b) => a.low - b.low)) {
    const last = runs.at(-1);
    if (last && interval.low < last.high)
      last.high = Math.max(last.high, interval.high);
    else runs.push({ ...interval });
  }
  const run = runs.find(({ low, high }) => low < 0 && high > 0);
  if (!run) return 0;
  if (-run.low === run.high) return aboveOnTie ? run.low : run.high;
  return -run.low < run.high ? run.low : run.high;
}
