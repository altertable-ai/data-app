import { assertAuthoring } from './invariant.ts';

/** Suggests known names in editors while accepting any string. */
type LiteralUnion<T extends string> = T | (string & {});

/** The palette's slots, `--atbl-chart-1` to `--atbl-chart-10` in tokens.css. */
const chartPaletteSize = 10;

const otherChartColor = 'var(--atbl-chart-other)';

/** Select a palette slot by zero-based position, wrapping after the last slot. */
export function chartPaletteColor(index: number): string {
  assertAuthoring(
    Number.isSafeInteger(index) && index >= 0,
    'Chart color positions must be nonnegative integers.'
  );
  return `var(--atbl-chart-${(index % chartPaletteSize) + 1})`;
}

/** Resolve a stable category ID to a color, reserving silver for "other".
 * Different IDs can hash to the same palette slot. */
export function chartColor(id: LiteralUnion<'other'>): string {
  if (id === 'other') return otherChartColor;
  let hash = 2_166_136_261;
  for (const character of id) {
    // String iteration yields whole characters, so a code point always exists.
    const codePoint = character.codePointAt(0) ?? 0;
    hash = Math.imul(hash ^ codePoint, 16_777_619);
  }
  return chartPaletteColor(hash >>> 0);
}

export function chartItemColor(id: string, index: number): string {
  return id === 'other' ? otherChartColor : chartPaletteColor(index);
}

export const chartBarFill =
  'var(--atbl-chart-fill, color-mix(in srgb, var(--atbl-chart-1) 75%, var(--atbl-surface)))';
