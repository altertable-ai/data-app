import type { BreakdownPart } from './bindings.ts';
import type { Drill } from './exploration.ts';

/** One member of a breakdown as readers know it. */
export type BreakdownRow = BreakdownPart & { label: string; drill?: Drill };
/** The same with both periods, a missing one counting as 0. */
type DriverPart = BreakdownRow & {
  current: number;
  previous: number;
  /** The earlier period measured nothing, rather than 0. */
  isNew: boolean;
};
export type Drivers = {
  parts: readonly (DriverPart & { change: number })[];
  /** How far the parts' changes are from each following the total: 0 when all moved at
   * its rate, 1 when what one gained beyond that equals the whole change. */
  unevenness: number;
  /** The part that pushed the total its way the most, beyond the total's own rate. */
  lead: DriverPart & { change: number };
};

/** Below this, a breakdown only repeats that the total changed. */
export const uneven = 0.15;

/** Each part's own change, largest first, for a number that is not their sum. */
export function changesOf(parts: readonly DriverPart[]): Drivers['parts'] {
  return byChange(
    presentParts(parts).map(part => ({
      ...part,
      change: part.current - part.previous,
    }))
  );
}

function presentParts(parts: readonly DriverPart[]) {
  return parts.filter(part => part.current || part.previous);
}

function byChange<Part extends { change: number }>(parts: readonly Part[]) {
  return parts.toSorted((a, b) => Math.abs(b.change) - Math.abs(a.change));
}

/** How a breakdown's parts add up to a total's change. Undefined when they do not add up,
 * as with averages, distinct counts, or a list cut short. */
export function driversOf(
  parts: readonly DriverPart[],
  total: { current: number; previous: number }
): Drivers | undefined {
  const present = presentParts(parts);
  if (
    present.length === 0 ||
    !addsUp(present, part => part.current, total.current) ||
    !addsUp(present, part => part.previous, total.previous)
  )
    return undefined;
  const change = total.current - total.previous;
  const direction = Math.sign(change) || 1;
  const changed = present.map(part => {
    const own = part.current - part.previous;
    const expected = total.previous
      ? change * (part.previous / total.previous)
      : 0;
    return { ...part, change: own, excess: (own - expected) * direction };
  });
  const lead = changed.reduce((most, part) =>
    part.excess > most.excess ? part : most
  );
  // Parts can offset each other while the total barely moves, so the scale has a floor.
  const scale = Math.max(Math.abs(change), Math.abs(total.previous) * 0.05);
  const moved = changed.reduce((sum, part) => sum + Math.abs(part.excess), 0);
  // A steady total with only small shifts underneath is noise.
  const steady =
    Math.abs(change) < Math.abs(total.previous) * 0.02 &&
    moved / 2 < Math.abs(total.previous) * 0.2;
  return {
    parts: byChange(changed),
    unevenness: scale && !steady ? moved / 2 / scale : 0,
    lead,
  };
}

function addsUp(
  parts: readonly DriverPart[],
  value: (part: DriverPart) => number,
  total: number
) {
  const sum = parts.reduce((all, part) => all + value(part), 0);
  return Math.abs(sum - total) <= Math.max(1e-6, Math.abs(total) * 1e-4);
}
