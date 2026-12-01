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

const categoricalColors = Array.from({ length: chartPaletteSize }, (_, index) =>
  chartColor(index)
);

/** One allocator per series list. Explicit palette tokens and Other consume no automatic slot. */
export function createChartColorAllocator(reserved?: ReadonlySet<string>) {
  const available = reserved?.size
    ? categoricalColors.filter(color => !reserved.has(color))
    : categoricalColors;
  const slots = available.length ? available : categoricalColors;
  let index = 0;
  return (key: unknown) =>
    key === 'other' ? chartColor('other') : slots[index++ % slots.length]!;
}

export const chartBarFill =
  'var(--atbl-chart-fill, color-mix(in srgb, var(--atbl-chart-1) 75%, var(--atbl-surface)))';
