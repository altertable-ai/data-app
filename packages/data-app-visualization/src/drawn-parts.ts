import { chartPaletteSize } from './chartColor.ts';
import { useStaticMode } from './VisualizationProvider.tsx';

/** The parts to draw, in their order. An image cannot name a sliver on hover, so
 * past the palette, where colors would repeat, it sums the smallest as `others`. */
export function useDrawnParts<Part extends { value: number }>(
  parts: readonly Part[]
): {
  drawn: readonly Part[];
  others: { label: string; value: number } | null;
} {
  const staticMode = useStaticMode();
  if (!staticMode || parts.length <= chartPaletteSize)
    return { drawn: parts, others: null };
  const bySize = [...parts].sort((a, b) => b.value - a.value);
  const largest = new Set(bySize.slice(0, chartPaletteSize - 1));
  const small = bySize.slice(chartPaletteSize - 1);
  return {
    drawn: parts.filter(part => largest.has(part)),
    others: {
      label: `${small.length} others`,
      value: small.reduce((sum, part) => sum + part.value, 0),
    },
  };
}
