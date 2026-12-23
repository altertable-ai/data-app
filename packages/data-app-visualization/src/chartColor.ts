import { assertAuthoring } from './invariant.ts';

/** Suggests known names in editors while accepting any string. */
type LiteralUnion<T extends string> = T | (string & {});

/** The palette's slots, `--atbl-chart-1` to `--atbl-chart-10` in tokens.css. */
export const chartPaletteSize = 10;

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

export type DivergingColorsOptions = {
  /** The color of the strongest category on the high side, such as "Strongly
   * agree". Defaults to the first chart color. */
  color?: string;
  /** The color of the strongest category on the low side. Defaults to the
   * fourth chart color. */
  belowColor?: string;
};

/** Colors for `count` ordered categories either side of a middle, such as
 * survey answers from "Strongly disagree" to "Strongly agree": the low side in
 * `belowColor`, the high side in `color`, weaker toward the middle, and a
 * neutral middle when `count` is odd. Weaker steps lose saturation, not
 * lightness, so each one reads as a fill in every theme. */
export function divergingColors(
  count: number,
  {
    color = chartPaletteColor(0),
    belowColor = chartPaletteColor(3),
  }: DivergingColorsOptions = {}
): string[] {
  const side = Math.floor(count / 2);
  function step(base: string, strength: number) {
    const percent = Math.round(35 + (65 * strength) / side);
    return `color-mix(in oklab, ${base} ${percent}%, var(--atbl-muted))`;
  }
  return [
    ...Array.from({ length: side }, (_, index) =>
      step(belowColor, side - index)
    ),
    ...(count % 2 === 1 ? [otherChartColor] : []),
    ...Array.from({ length: side }, (_, index) => step(color, index + 1)),
  ];
}

/** The text color that reads on a fill: white on dark and mid-tone fills,
 * else a dark shade of the fill's own hue. It picks the ink with the higher
 * APCA contrast, the perceptual measure of WCAG 3, which favors white on
 * saturated mid tones, and keeps WCAG 2 contrast at 3:1 or more. Pass any CSS
 * color, such as `var(--atbl-chart-3)` or a `colorScale` result, and set the
 * result as `color` on HTML or `fill` on SVG text. Browsers without relative
 * colors keep the inherited text color. `<PlotLabel inside>` uses it. */
export function textColorOn(fill: string): string {
  // The switch sits at OKLCH lightness 0.66, luminance 0.29: below it white
  // reads better (APCA) and keeps 3:1, above it the dark ink keeps over 6.5:1.
  // The dark ink nears black close to the switch and takes on the fill's hue
  // on light fills.
  const light = 'clamp(0, (0.66 - l) * 1000, 1)';
  return `oklch(from ${fill} max(${light}, clamp(0, (l - 0.66) * 1.2, 0.24)) calc(c * 0.25 * (1 - ${light})) h)`;
}
