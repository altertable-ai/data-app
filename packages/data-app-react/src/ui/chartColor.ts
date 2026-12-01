import { chartPaletteSize, invariant } from '@altertable/data-app/internal';

/** A zero-based palette position, the reserved "other" aggregate, or a stable ID.
 * Arbitrary strings hash independently and can collide. Use positions from a shared
 * category order when distinct colors must match across charts. */
export function chartColor(id: string | number): string {
  if (id === 'other') return 'var(--atbl-chart-other)';
  if (typeof id === 'number') {
    invariant(
      Number.isSafeInteger(id) && id >= 0,
      'Chart color positions must be nonnegative integers.'
    );
    return `var(--atbl-chart-${(id % chartPaletteSize) + 1})`;
  }

  let hash = 2_166_136_261;
  for (const codePoint of id)
    hash = Math.imul(hash ^ codePoint.codePointAt(0)!, 16_777_619);
  return chartColor(hash >>> 0);
}

export const chartBarFill =
  'var(--atbl-chart-fill, color-mix(in srgb, var(--atbl-chart-1) 75%, var(--atbl-surface)))';
