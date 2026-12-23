import {
  type HeatedBubble,
  type MapCluster,
  clusterBubbles,
} from './clusters.ts';
import { ease, mix } from './easing.ts';
import type { Place } from './geography.ts';

/** How long a country takes to fly into a cluster or out of it. */
const GATHER_MS = 70;

/** A cluster as drawn, with how much it holds others so far. */
export type ShownCluster = MapCluster & { clustered: number };

type GatheringOptions = {
  /** The radius of a bubble that holds this much heat. */
  getRadius: (heat: number) => number;
  /** Countries join and leave clusters at once. */
  isStill: boolean;
  /** Clusters must not depend on the ones drawn before. */
  isImmediate: boolean;
};

/** Moves countries into the clusters they are part of, and out of them again. */
export function createGathering({
  getRadius,
  isStill,
  isImmediate,
}: GatheringOptions) {
  /** Where each country is on this frame, when it faces the viewer. */
  let bubbleByCode: ReadonlyMap<string, HeatedBubble> = new Map();
  /** The cluster each country is part of, by the code of its first country. */
  let leadByCode = new Map<string, string>();
  /**
   * How far each country has flown into its cluster, from 0 at its own place to
   * 1 inside it, and back as it leaves.
   */
  const flights = new Map<string, { lead: string; share: number }>();

  /** Where a country is drawn: at its place, in its cluster, or on its way. */
  function getShownPlace(bubble: HeatedBubble): Place {
    const flight = flights.get(bubble.code);
    const lead = flight && bubbleByCode.get(flight.lead);
    if (!flight || !lead) return bubble;
    return {
      x: mix(bubble.x, lead.x, flight.share),
      y: mix(bubble.y, lead.y, flight.share),
      depth: mix(bubble.depth, lead.depth, flight.share),
    };
  }

  return {
    getBubble: (code: string) => bubbleByCode.get(code),
    /**
     * Takes where countries are now, and whether they may share bubbles. Returns
     * whether some are still on their way.
     */
    step(
      elapsed: number,
      bubbles: ReadonlyMap<string, HeatedBubble>,
      canCluster: boolean
    ): boolean {
      bubbleByCode = bubbles;
      const clusters = canCluster
        ? clusterBubbles([...bubbles.values()], {
            getRadius,
            previousLeads: isImmediate ? new Map() : leadByCode,
          })
        : [];
      leadByCode = new Map(
        clusters.flatMap(({ code, others }) =>
          others.map(other => [other, code] as const)
        )
      );
      let isMoving = false;
      for (const code of flights.keys())
        if (!bubbles.has(code)) flights.delete(code);
      for (const code of bubbles.keys()) {
        const lead = leadByCode.get(code);
        const flight = flights.get(code);
        const target = lead === undefined ? 0 : 1;
        const share = flight?.share ?? 0;
        const isThere = isStill || Math.abs(target - share) < 0.01;
        if (!isThere) isMoving = true;
        const nextShare = isThere
          ? target
          : mix(share, target, ease(elapsed, GATHER_MS));
        const nextLead = lead ?? flight?.lead;
        if (nextShare === 0 || nextLead === undefined) flights.delete(code);
        else flights.set(code, { lead: nextLead, share: nextShare });
      }
      return isMoving;
    },
    /**
     * The clusters, largest first, each as large as what has reached it so far,
     * and the countries on their way in or out.
     */
    getMarks(): { clusters: ShownCluster[]; travelers: ShownCluster[] } {
      const othersByLead = new Map<string, string[]>();
      // Each cluster's countries come in order, largest first.
      for (const [code, lead] of leadByCode) {
        const others = othersByLead.get(lead);
        if (others) others.push(code);
        else othersByLead.set(lead, [code]);
      }
      const pulled = new Map<string, { squaredHeat: number; share: number }>();
      const travelers: ShownCluster[] = [];
      for (const [code, { lead, share }] of flights) {
        const bubble = bubbleByCode.get(code);
        // One that leaves its cluster is drawn as its own on the way out.
        if (!bubble || !leadByCode.has(code)) continue;
        const total = pulled.get(lead) ?? { squaredHeat: 0, share: 0 };
        pulled.set(lead, {
          squaredHeat: total.squaredHeat + bubble.heat ** 2 * share,
          share: total.share + share,
        });
        if (share > 0.98) continue;
        // It shrinks into the cluster as the cluster grows to hold it.
        travelers.push({
          ...bubble,
          ...getShownPlace(bubble),
          radius: Math.max(getRadius(0), bubble.radius * (1 - share)),
          others: [],
          clustered: 0,
        });
      }
      const clusters = [...bubbleByCode.values()]
        .filter(({ code }) => !leadByCode.has(code))
        .map((bubble): ShownCluster => {
          const { squaredHeat = 0, share = 0 } = pulled.get(bubble.code) ?? {};
          const heat = Math.sqrt(bubble.heat ** 2 + squaredHeat);
          return {
            ...bubble,
            ...getShownPlace(bubble),
            heat,
            radius: getRadius(heat),
            others: othersByLead.get(bubble.code) ?? [],
            clustered: Math.min(share, 1),
          };
        })
        .sort((a, b) => b.radius - a.radius);
      return { clusters, travelers };
    },
  };
}
