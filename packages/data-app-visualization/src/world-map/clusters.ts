import type { Bubble } from './geography.ts';

/** `heat` goes from 0 to 1, and grows with the square root of the value. */
export type HeatedBubble = Bubble & { heat: number };

/** Countries whose bubbles would overlap, drawn as one at the largest of them. */
export type MapCluster = HeatedBubble & {
  /** The countries gathered into the first one, largest first. */
  others: readonly string[];
};

type ClusterOptions = {
  /** The radius of a bubble that holds this much heat. */
  getRadius: (heat: number) => number;
  /** The cluster each country was part of, by the code of its first country. */
  previousLeads: ReadonlyMap<string, string>;
};

/** Bubbles this close look crowded even before they touch. */
const JOIN_GAP_PX = 2;
/**
 * Countries part of a cluster need more room to leave it than to join it, so
 * a map that moves a little doesn't make them blink in and out.
 */
const STAY_SHARE = 1.25;

/**
 * Gathers bubbles that would overlap, as marker clustering does on maps. The
 * largest bubble leads, keeps its place, and grows to hold the others' heat, so
 * its area stays true to their total. A grown cluster can reach more bubbles,
 * so it keeps gathering until none is left within reach.
 */
export function clusterBubbles(
  bubbles: readonly HeatedBubble[],
  { getRadius, previousLeads }: ClusterOptions
): MapCluster[] {
  const sorted = bubbles.toSorted((a, b) => b.heat - a.heat);
  const gathered = new Set<string>();
  const clusters: MapCluster[] = [];

  for (const lead of sorted) {
    if (gathered.has(lead.code)) continue;
    gathered.add(lead.code);
    const others: HeatedBubble[] = [];
    let squaredHeat = lead.heat ** 2;
    let radius = lead.radius;
    let hasGrown = true;
    while (hasGrown) {
      hasGrown = false;
      for (const bubble of sorted) {
        if (gathered.has(bubble.code)) continue;
        const share =
          previousLeads.get(bubble.code) === lead.code ? STAY_SHARE : 1;
        const reach = (radius + bubble.radius) * share + JOIN_GAP_PX;
        if (Math.hypot(bubble.x - lead.x, bubble.y - lead.y) >= reach) {
          continue;
        }
        gathered.add(bubble.code);
        others.push(bubble);
        squaredHeat += bubble.heat ** 2;
        radius = getRadius(Math.sqrt(squaredHeat));
        hasGrown = true;
      }
    }
    clusters.push({
      ...lead,
      heat: Math.sqrt(squaredHeat),
      radius,
      // A cluster that grew can reach larger bubbles than it first gathered.
      others: others.sort((a, b) => b.heat - a.heat).map(({ code }) => code),
    });
  }
  return clusters;
}

/** The cluster's first country, then the others. */
export function getClusterCountries({
  code,
  others,
}: MapCluster): readonly string[] {
  return [code, ...others];
}

/** Opening a cluster fits its countries in this share of the view… */
const CLUSTER_FIT_SHARE = 0.5;
/** …and leaves at least this much room between its closest neighbors. */
const CLUSTER_SPLIT_GAP_PX = 6;
const MIN_CLUSTER_GROWTH = 1.5;

/** How much closer to zoom until a cluster's countries have room of their own,
 * as maps do when a cluster of markers is clicked. */
export function getOpeningGrowth(
  members: readonly Bubble[],
  view: { width: number; height: number }
): number {
  // The growth that parts the first pair of neighbors, and the one that parts them all.
  let firstSplit = Infinity;
  let lastSplit = 0;
  for (const [index, a] of members.entries()) {
    for (const b of members.slice(index + 1)) {
      const room = a.radius + b.radius + CLUSTER_SPLIT_GAP_PX;
      const growth = room / Math.max(Math.hypot(a.x - b.x, a.y - b.y), 1);
      firstSplit = Math.min(firstSplit, growth);
      lastSplit = Math.max(lastSplit, growth);
    }
  }
  const left = Math.min(...members.map(({ x, radius }) => x - radius));
  const right = Math.max(...members.map(({ x, radius }) => x + radius));
  const top = Math.min(...members.map(({ y, radius }) => y - radius));
  const bottom = Math.max(...members.map(({ y, radius }) => y + radius));
  const fitGrowth =
    CLUSTER_FIT_SHARE *
    Math.min(view.width / (right - left), view.height / (bottom - top));
  return Math.min(
    Math.max(fitGrowth, firstSplit, MIN_CLUSTER_GROWTH),
    Math.max(lastSplit, MIN_CLUSTER_GROWTH)
  );
}
