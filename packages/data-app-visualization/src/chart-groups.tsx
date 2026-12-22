import { chartItemColor } from './chartColor.ts';
import { ChartLegend } from './ChartLegend.tsx';

export type GroupColors = ReadonlyMap<string, string>;

/** A color per group, in the order marks first name them. */
export function groupColors(groups: Iterable<string | undefined>): GroupColors {
  const colors = new Map<string, string>();
  for (const group of groups)
    if (group !== undefined && !colors.has(group))
      colors.set(group, chartItemColor(group, colors.size));
  return colors;
}

/** A mark's color: its group's, or neutral beside groups when it has none. */
export function groupColor(colors: GroupColors, group: string | undefined) {
  return (
    (group === undefined ? undefined : colors.get(group)) ??
    (colors.size ? 'var(--atbl-muted)' : 'var(--atbl-chart-1)')
  );
}

/** One legend entry per group of points. */
export function groupItems(colors: GroupColors) {
  return [...colors].map(([group, color]) => (
    <ChartLegend.Item key={group} group={group}>
      <ChartLegend.Marker kind="point" color={color} />
      <ChartLegend.Label>{group}</ChartLegend.Label>
    </ChartLegend.Item>
  ));
}
