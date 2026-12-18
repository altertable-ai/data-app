export type SpreadLabelsOptions = {
  /** The least distance between label centers. Defaults to 16, one
   * `<PlotLabel>` line. */
  gap?: number;
  /** The range labels stay inside, such as the plot's top and bottom. */
  within?: readonly [number, number];
};

/** Moves labels that would collide apart along one axis, such as values at
 * the ends of lines, keeping their order. Returns each item's position. When
 * they cannot all fit `within`, they keep `gap` and run past its start. */
export function spreadLabels<Item>(
  items: readonly Item[],
  position: (item: Item) => number,
  { gap = 16, within = [-Infinity, Infinity] }: SpreadLabelsOptions = {}
): (item: Item) => number {
  const [start, end] = [Math.min(...within), Math.max(...within)];
  const sorted = items
    .map(item => ({ item, at: position(item) }))
    .sort((a, b) => a.at - b.at);
  let previous = start - gap;
  for (const label of sorted) {
    label.at = Math.max(label.at, previous + gap);
    previous = label.at;
  }
  let next = end + gap;
  for (const label of sorted.toReversed()) {
    label.at = Math.min(label.at, next - gap);
    next = label.at;
  }
  const placed = new Map(sorted.map(({ item, at }) => [item, at]));
  return item => placed.get(item) ?? position(item);
}
